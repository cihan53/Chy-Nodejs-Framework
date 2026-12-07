/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github: https://github.com/cihan53/
 */

import express, { Express, NextFunction, Request, Response } from "express";
import { createServer as httpsCreate, Server as HttpsServer } from "https";
import { createServer as httpCreate, Server as HttpServer } from "http";
import bodyParser = require("body-parser");
import compression from "compression";
import cors from "cors";
import methodOverride from "method-override";
import { HttpAdapterConfig, HttpMethod, IHttpAdapter, RouteHandler } from "./IHttpAdapter";
import { Utils } from "../requiments/Utils";

export class ExpressAdapter implements IHttpAdapter {
    public readonly name = "express";
    private app: Express;
    private httpServer: HttpServer | HttpsServer | null = null;

    constructor(existingApp?: Express) {
        this.app = existingApp ?? express();
        this.defineRequestProperties();
    }

    private defineRequestProperties(): void {
        const reqProto = this.app.request as any;
        for (const prop of ["reqId", "user", "identity"]) {
            if (!Object.getOwnPropertyDescriptor(reqProto, prop)) {
                Object.defineProperty(reqProto, prop, {
                    configurable: true,
                    enumerable: true,
                    writable: true
                });
            }
        }
    }

    public getNativeApp(): Express {
        return this.app;
    }

    public initMiddleware(config: HttpAdapterConfig = {}): void {
        const limit = config.bodyLimit || "1mb";

        // Assign unique request ID per incoming request
        this.app.use((req: any, _res: Response, next: NextFunction) => {
            if (!req.reqId) {
                req.reqId = Utils.uniqueId("chyz_req_");
            }
            next();
        });

        this.app.use(bodyParser.json({ limit }));
        this.app.use(bodyParser.urlencoded({ limit, extended: true }));
        this.app.use(methodOverride() as any);
        this.app.use(cors(config.cors) as any);

        if (config.compression !== false) {
            const shouldCompress = (req: Request, res: Response): boolean => {
                if (req.headers["x-no-compression"] || res.getHeader("Content-Type") === "text/event-stream") {
                    return false;
                }
                return compression.filter(req, res);
            };
            this.app.use(compression({ filter: shouldCompress }));
        }

        if (config.staticFilePath) {
            this.app.use(express.static(config.staticFilePath));
        }

        if (config.middlewares) {
            for (const key of Object.keys(config.middlewares)) {
                const mw = config.middlewares[key];
                if (mw?.keycloak) {
                    this.app.use(mw.keycloak.middleware(mw.config));
                } else if (typeof mw === "function") {
                    this.app.use(mw);
                }
            }
        }
    }

    public use(...args: any[]): void {
        (this.app.use as any)(...args);
    }

    public registerRoute(
        method: HttpMethod,
        path: string,
        handler: RouteHandler,
        middlewares: any[] = []
    ): void {
        const normalizedMethod = method.toLowerCase() as HttpMethod;
        const routeMiddlewares = Array.isArray(middlewares) ? middlewares : [middlewares];

        (this.app as any)[normalizedMethod](
            path,
            ...routeMiddlewares,
            async (req: Request, res: Response, next: NextFunction) => {
                await handler(req, res, next);
            }
        );
    }

    public registerErrorHandlers(errorResponder?: any, errorHandler?: any): void {
        if (errorResponder) {
            this.app.use(errorResponder);
        }
        if (errorHandler) {
            this.app.use(errorHandler);
        }
    }

    public listen(port: number, ssl?: any, callback?: () => void): HttpServer | HttpsServer {
        if (ssl) {
            this.httpServer = httpsCreate(ssl, this.app);
        } else {
            this.httpServer = httpCreate(this.app);
        }
        this.httpServer.listen(port, callback);
        return this.httpServer;
    }

    public async close(): Promise<void> {
        if (!this.httpServer) return;
        return new Promise((resolve, reject) => {
            this.httpServer!.close((err) => {
                if (err) reject(err);
                else resolve();
            });
        });
    }

    public isHeadersSent(res: Response): boolean {
        return Boolean(res?.headersSent);
    }

    public sendJson(res: Response, statusCode: number, payload: any): void {
        if (!this.isHeadersSent(res)) {
            res.status(statusCode).json(payload);
        }
    }

    public send(res: Response, statusCode: number, payload: any, contentType?: string): void {
        if (!this.isHeadersSent(res)) {
            if (contentType) {
                res.type(contentType);
            }
            res.status(statusCode).send(payload);
        }
    }

    public setHeader(res: Response, key: string, value: string): void {
        if (res && !this.isHeadersSent(res)) {
            res.setHeader(key, value);
        }
    }

    public getHeader(req: Request, key: string): string | string[] | undefined {
        if (!req?.headers || !key) return undefined;
        const target = key.toLowerCase();
        const foundKey = Object.keys(req.headers).find((k) => k.toLowerCase() === target);
        return foundKey ? req.headers[foundKey] : undefined;
    }

    public getPath(req: Request): string {
        return req?.path || req?.url || "";
    }

    public getMethod(req: Request): string {
        return String(req?.method || "GET").toUpperCase();
    }

    public getIp(req: Request): string {
        if (!req) return "";
        const xff = this.getHeader(req, "x-forwarded-for");
        if (xff) {
            const firstIp = Array.isArray(xff) ? xff[0] : String(xff).split(",")[0];
            return firstIp.trim().replace(/:\d+$/, "");
        }
        return req.ip || req.socket?.remoteAddress || "";
    }
}
