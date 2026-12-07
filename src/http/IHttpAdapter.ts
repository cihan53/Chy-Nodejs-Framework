/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github: https://github.com/cihan53/
 */

export type HttpMethod = 'get' | 'post' | 'put' | 'delete' | 'patch' | 'options' | 'head';

export interface HttpAdapterConfig {
    bodyLimit?: string;
    staticFilePath?: string;
    cors?: any;
    compression?: boolean;
    middlewares?: Record<string, any>;
}

export type RouteHandler = (req: any, res: any, next?: any) => Promise<any> | any;

/**
 * Abstract HTTP Server Adapter contract.
 * Allows Chyz to wrap Express (default), Fastify, or other Node.js HTTP engines
 * beneath a unified controller, filter, and RBAC pipeline.
 */
export interface IHttpAdapter {
    readonly name: string;

    /**
     * Returns the underlying framework instance (e.g., Express app or Fastify instance).
     */
    getNativeApp(): any;

    /**
     * Configures core HTTP middlewares (body parser, CORS, compression, static files, custom middlewares).
     */
    initMiddleware(config: HttpAdapterConfig): void;

    /**
     * Registers a global or path-scoped middleware/plugin on the underlying HTTP engine.
     */
    use(...args: any[]): void;

    /**
     * Registers a single route with optional route-level middlewares and the main Chyz pipeline handler.
     */
    registerRoute(method: HttpMethod, path: string, handler: RouteHandler, middlewares?: any[]): void;

    /**
     * Registers fallback error handlers on the underlying HTTP engine.
     */
    registerErrorHandlers(errorResponder?: any, errorHandler?: any): void;

    /**
     * Starts listening on the given port (with optional SSL config).
     */
    listen(port: number, ssl?: any, callback?: () => void): any;

    /**
     * Gracefully closes the active HTTP/HTTPS server.
     */
    close(): Promise<void>;

    /**
     * Checks whether response headers have already been sent.
     */
    isHeadersSent(res: any): boolean;

    /**
     * Sends a JSON response with the specified HTTP status code.
     */
    sendJson(res: any, statusCode: number, payload: any): void;

    /**
     * Sends a raw or typed response (JSON, XML, text, etc.) with the specified HTTP status code.
     */
    send(res: any, statusCode: number, payload: any, contentType?: string): void;

    /**
     * Sets a response header in a framework-agnostic manner.
     */
    setHeader(res: any, key: string, value: string): void;

    /**
     * Reads a request header case-insensitively in a framework-agnostic manner.
     */
    getHeader(req: any, key: string): string | string[] | undefined;

    /**
     * Extracts the request path in a framework-agnostic manner.
     */
    getPath(req: any): string;

    /**
     * Extracts the uppercase HTTP method in a framework-agnostic manner.
     */
    getMethod(req: any): string;

    /**
     * Extracts the client IP address in a framework-agnostic manner.
     */
    getIp(req: any): string;
}
