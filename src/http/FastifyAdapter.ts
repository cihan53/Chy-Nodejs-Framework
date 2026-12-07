/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github: https://github.com/cihan53/
 */

import { HttpAdapterConfig, HttpMethod, IHttpAdapter, RouteHandler } from "./IHttpAdapter";
import { Utils } from "../requiments/Utils";

/**
 * Optional Fastify HTTP Server Adapter.
 * Uses lazy `require("fastify")` so `fastify` is not a mandatory runtime dependency
 * when running with ExpressAdapter.
 */
export class FastifyAdapter implements IHttpAdapter {
    public readonly name = "fastify";
    private app: any;

    constructor(existingFastify?: any, options: Record<string, any> = {}) {
        if (existingFastify) {
            this.app = existingFastify;
        } else {
            let fastifyFactory: any;
            try {
                fastifyFactory = require("fastify");
            } catch (_e) {
                throw new Error(
                    "FastifyAdapter requires the 'fastify' package to be installed (npm install fastify)."
                );
            }
            const createFastify = fastifyFactory?.default ?? fastifyFactory;
            this.app = createFastify(options);
        }
    }

    public getNativeApp(): any {
        return this.app;
    }

    public initMiddleware(config: HttpAdapterConfig = {}): void {
        if (typeof this.app.addHook === "function") {
            this.app.addHook("onRequest", async (request: any, reply: any) => {
                if (!request.reqId) {
                    request.reqId = Utils.uniqueId("chyz_req_");
                }
                this.applyExpressCompat(request, reply);
            });
        }

        if (config.middlewares) {
            for (const key of Object.keys(config.middlewares)) {
                const mw = config.middlewares[key];
                if (typeof mw === "function") {
                    this.use(mw);
                }
            }
        }
    }

    /**
     * Attaches lightweight Express-compatible helpers onto Fastify request & reply
     * so existing Chyz controllers (`res.status().json()`, `res.setHeader()`, etc.)
     * work seamlessly without modification.
     */
    protected applyExpressCompat(request: any, reply: any): void {
        if (request && request.path === undefined) {
            request.path = (request.url || "").split("?")[0];
        }

        if (!reply) return;

        if (typeof reply.status !== "function" && typeof reply.code === "function") {
            reply.status = reply.code.bind(reply);
        } else if (typeof reply.code === "function") {
            const codeFn = reply.code.bind(reply);
            reply.status = (statusCode: number) => {
                codeFn(statusCode);
                return reply;
            };
        }

        if (typeof reply.json !== "function") {
            reply.json = (data: any) => {
                return reply.send(data);
            };
        }

        if (typeof reply.set !== "function") {
            reply.set = (key: string, value: string) => {
                reply.header(key, value);
                return reply;
            };
        }

        if (typeof reply.setHeader !== "function") {
            reply.setHeader = (key: string, value: string) => {
                reply.header(key, value);
                return reply;
            };
        }
    }

    public use(...args: any[]): void {
        if (typeof this.app.use === "function") {
            this.app.use(...args);
        } else if (typeof this.app.addHook === "function" && typeof args[0] === "function") {
            const middleware = args[0];
            this.app.addHook("preHandler", (request: any, reply: any, done: any) => {
                this.applyExpressCompat(request, reply);
                middleware(request, reply, done);
            });
        }
    }

    public registerRoute(
        method: HttpMethod,
        path: string,
        handler: RouteHandler,
        middlewares: any[] = []
    ): void {
        const normalizedMethod = method.toUpperCase();
        const routeMiddlewares = Array.isArray(middlewares) ? middlewares : [middlewares];

        const routeOptions: Record<string, any> = {
            method: normalizedMethod,
            url: path,
            handler: async (request: any, reply: any) => {
                this.applyExpressCompat(request, reply);

                for (const mw of routeMiddlewares) {
                    if (typeof mw === "function") {
                        await new Promise<void>((resolve, reject) => {
                            try {
                                mw(request, reply, (err?: any) => {
                                    if (err) reject(err);
                                    else resolve();
                                });
                            } catch (err) {
                                reject(err);
                            }
                        });
                        if (this.isHeadersSent(reply)) {
                            return;
                        }
                    }
                }

                await handler(request, reply, () => {});
            }
        };

        this.app.route(routeOptions);
    }

    public registerErrorHandlers(_errorResponder?: any, errorHandler?: any): void {
        if (errorHandler && typeof this.app.setErrorHandler === "function") {
            this.app.setErrorHandler((err: any, request: any, reply: any) => {
                this.applyExpressCompat(request, reply);
                errorHandler(err, request, reply, () => {});
            });
        }
    }

    public listen(port: number, _ssl?: any, callback?: () => void): any {
        const listenPromise = this.app.listen({ port, host: "0.0.0.0" });
        if (listenPromise && typeof listenPromise.then === "function") {
            listenPromise.then(() => {
                if (callback) callback();
            });
        } else if (callback) {
            callback();
        }
        return this.app.server ?? this.app;
    }

    public async close(): Promise<void> {
        if (typeof this.app.close === "function") {
            await this.app.close();
        }
    }

    public isHeadersSent(res: any): boolean {
        return Boolean(res?.sent || res?.raw?.headersSent || res?.headersSent);
    }

    public sendJson(res: any, statusCode: number, payload: any): void {
        if (!this.isHeadersSent(res)) {
            if (typeof res.code === "function") {
                res.code(statusCode).send(payload);
            } else if (typeof res.status === "function") {
                res.status(statusCode).send(payload);
            }
        }
    }

    public send(res: any, statusCode: number, payload: any, contentType?: string): void {
        if (!this.isHeadersSent(res)) {
            if (contentType && typeof res.type === "function") {
                res.type(contentType);
            }
            if (typeof res.code === "function") {
                res.code(statusCode).send(payload);
            } else if (typeof res.status === "function") {
                res.status(statusCode).send(payload);
            }
        }
    }

    public setHeader(res: any, key: string, value: string): void {
        if (res && !this.isHeadersSent(res)) {
            if (typeof res.header === "function") {
                res.header(key, value);
            } else if (typeof res.setHeader === "function") {
                res.setHeader(key, value);
            }
        }
    }

    public getHeader(req: any, key: string): string | string[] | undefined {
        if (!req?.headers || !key) return undefined;
        const target = key.toLowerCase();
        const foundKey = Object.keys(req.headers).find((k) => k.toLowerCase() === target);
        return foundKey ? req.headers[foundKey] : undefined;
    }

    public getPath(req: any): string {
        if (req?.routerPath) return req.routerPath;
        if (req?.path) return req.path;
        return (req?.url || "").split("?")[0];
    }

    public getMethod(req: any): string {
        return String(req?.method || "GET").toUpperCase();
    }

    public getIp(req: any): string {
        if (!req) return "";
        const xff = this.getHeader(req, "x-forwarded-for");
        if (xff) {
            const firstIp = Array.isArray(xff) ? xff[0] : String(xff).split(",")[0];
            return firstIp.trim().replace(/:\d+$/, "");
        }
        return req.ip || req.socket?.remoteAddress || req.raw?.socket?.remoteAddress || "";
    }
}
