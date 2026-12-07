/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { NextFunction, Request, Response } from "express";
import fs = require("fs");
import path = require("path");
import ip from "ip";
import validate from "validate.js";
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import relative from "dayjs/plugin/relativeTime";
import calendar from "dayjs/plugin/calendar";
import weekOfYear from "dayjs/plugin/weekOfYear";
import isTomorrow from "dayjs/plugin/isTomorrow";

import { BaseError, CEvents, CWebController, InvalidConfigException, Logs, ModelManager } from "./base";
import { Utils } from "./requiments/Utils";
import { RouteDefinition } from "./model/RouteDefinition";
import { ControllerDecoratorParams } from "./decorator/enums/ControllerDecoratorParams";
import { ExpressAdapter, IHttpAdapter } from "./http";

const EventEmitter = require("events").EventEmitter;
const em = new EventEmitter();

dayjs.extend(utc);
dayjs.extend(relative);
dayjs.extend(isTomorrow);
dayjs.extend(calendar);
dayjs.extend(weekOfYear);

validate.validators.array = (arrayItems: any, itemConstraints: any) => {
    if (!Utils.isArray(arrayItems)) return { errors: [{ error: "is not array" }] };
    const arrayItemErrors = arrayItems.reduce((errors: any, item: any, index: any) => {
        const error = validate(item, itemConstraints);
        if (error) errors[index] = { error: error };
        return errors;
    }, {});

    return Utils.isEmpty(arrayItemErrors) ? null : { errors: arrayItemErrors };
};

validate.validators.tokenString = (items: any, itemConstraints: any) => {
    const arrayItems = String(items || "").split(",");
    const arrayItemErrors = arrayItems.reduce((errors: any, item: any, index: any) => {
        const error = validate(item, itemConstraints);
        if (error) errors[index] = { error: error };
        return errors;
    }, {});

    return Utils.isEmpty(arrayItemErrors) ? null : { errors: arrayItemErrors };
};

validate.extend(validate.validators.datetime, {
    parse: function (value: any, _options: any) {
        return +dayjs().utc(value);
    },
    format: function (value: any, options: any) {
        const format = options.dateOnly ? "YYYY-MM-DD" : "YYYY-MM-DD hh:mm:ss";
        return dayjs().utc(value).format(format);
    }
});

export interface BaseChyzConfig {
    port?: number | string;
    logs?: Logs;
    components?: Record<string, any>;
    middlewares?: Record<string, any>;
    controllerpath?: string;
    staticFilePath?: string;
    adapter?: IHttpAdapter;
    ssl?: any;
    autoLoadModels?: boolean;
}

const defaultAdapter = new ExpressAdapter();

export default class BaseChyz {
    private config: BaseChyzConfig | any = {};
    static httpServer: any;
    static adapter: IHttpAdapter = defaultAdapter;
    static propvider: any = defaultAdapter.getNativeApp();
    private _port: number = 3001;
    static db: any;
    static date: any = dayjs;
    static routes: any;
    static logs: Logs = new Logs();
    private static _validate: any = validate;
    private _controllerpath: string = "Controllers";
    private static controllers: Array<CWebController> = [];
    public static components: Record<string, any> = {};
    public static middlewares: Record<string, any> = {};
    private static _EventEmitter: any = em;

    /**
     * Sets the active HTTP server adapter (e.g., ExpressAdapter or FastifyAdapter).
     */
    public static setAdapter(adapter: IHttpAdapter): void {
        BaseChyz.adapter = adapter;
        BaseChyz.propvider = adapter.getNativeApp();
    }

    public static get provider(): any {
        return BaseChyz.propvider;
    }

    static get EventEmitter(): any {
        return this._EventEmitter;
    }

    static set EventEmitter(value: any) {
        this._EventEmitter = value;
    }

    get controllerpath(): string {
        return this._controllerpath;
    }

    set controllerpath(value: string) {
        this._controllerpath = value;
    }

    async init() {
        if (Object.prototype.hasOwnProperty.call(this.config, "port") && this.config.port !== undefined) {
            this.port = Number(this.config.port);
        }

        if (this.config.controllerpath) {
            this.controllerpath = this.config.controllerpath;
        }

        if (this.config.autoLoadModels !== false) {
            this.loadModels();
        }

        this.middleware();

        await this.loadController();

        BaseChyz.adapter.registerErrorHandlers(
            this.errorResponder.bind(this),
            this.errorHandler.bind(this)
        );
    }

    get port(): number {
        return this._port;
    }

    set port(value: number) {
        this._port = value;
    }

    static get validate(): any {
        return this._validate;
    }

    static set validate(value: any) {
        this._validate = value;
    }

    async app(config: BaseChyzConfig | any = {}): Promise<BaseChyz> {
        BaseChyz.EventEmitter.emit(CEvents.ON_INIT_BEFORE, this, config);

        this.config = config;

        if (config.adapter) {
            BaseChyz.setAdapter(config.adapter);
        } else {
            // Reset to a clean ExpressAdapter instance on new app() bootstrap
            BaseChyz.setAdapter(new ExpressAdapter());
        }

        BaseChyz.controllers = [];
        BaseChyz.components = {};
        BaseChyz.middlewares = {};

        if (this.config.logs instanceof Logs) {
            BaseChyz.logs = this.config.logs;
        } else if (!Object.prototype.hasOwnProperty.call(this.config, "logs")) {
            BaseChyz.logs = new Logs();
        }

        const rawComponents = Utils.findKeyValue(config, "components");
        if (rawComponents) {
            const components = { ...rawComponents };

            if (components.db) {
                const comp = components.db;
                BaseChyz.debug("First initial database component", "db");
                try {
                    BaseChyz.components["db"] = Utils.createObject(new comp.class(), comp);
                    await BaseChyz.components["db"]?.init();
                    delete components.db;
                } catch (e) {
                    BaseChyz.error("Create Component Error", e);
                }
            }

            for (const componentsKey of Object.keys(components)) {
                const comp = components[componentsKey];
                BaseChyz.debug("Create Component", componentsKey);
                try {
                    BaseChyz.components[componentsKey] = Utils.createObject(new comp.class(), comp);
                    await BaseChyz.components[componentsKey]?.init();
                } catch (e) {
                    BaseChyz.error("Create Component Error", e);
                }
            }
        }

        const middlewares = Utils.findKeyValue(config, "middlewares");
        if (middlewares) {
            for (const middlewareKey of Object.keys(middlewares)) {
                const mw = middlewares[middlewareKey];
                BaseChyz.debug("Create middlewares", middlewareKey);
                BaseChyz.middlewares[middlewareKey] = mw;
            }
        }

        await this.init();

        BaseChyz.EventEmitter.emit(CEvents.ON_INIT_AFTER, this, config);
        return this;
    }

    public static trace(...args: any[]) {
        BaseChyz.logs.fatal(...args);
    }

    public static debug(...args: any[]) {
        BaseChyz.logs.debug(...args);
    }

    public static info(...args: any[]) {
        BaseChyz.logs.info(...args);
    }

    public static warn(...args: any[]) {
        BaseChyz.logs.warn(...args);
    }

    public static error(...args: any[]) {
        BaseChyz.logs.error(...args);
    }

    public static fatal(...args: any[]) {
        BaseChyz.logs.fatal(...args);
    }

    public static warning(...args: any[]) {
        BaseChyz.logs.warn(...args);
    }

    public static t(text: string, params?: any): string {
        if (!text) return "";
        const lang: Record<string, string> = {};
        if (Object.prototype.hasOwnProperty.call(lang, text)) {
            text = lang[text];
        }
        return typeof (text as any).tokenReplace === "function" && params
            ? (text as any).tokenReplace(params)
            : text;
    }

    public errorLogger(error: any, _req: any, _res: any, next: any) {
        BaseChyz.error(error);
        next(error);
    }

    public errorResponder(error: any, _req: any, res: any, next: any) {
        if (error?.type === "redirect") {
            res.redirect("/error");
        } else if (error?.type === "time-out") {
            res.status(408).json(error);
        } else {
            next(error);
        }
    }

    public errorHandler(err: any, _req: any, res: any, next: any) {
        if (BaseChyz.adapter.isHeadersSent(res)) {
            return next(err);
        }
        if (err instanceof BaseError) {
            return BaseChyz.adapter.sendJson(res, err.statusCode || 500, err.toJSON());
        }
        BaseChyz.adapter.sendJson(res, 500, {
            success: false,
            code: 500,
            message: err?.message || String(err)
        });
    }

    public static getComponent(key: string) {
        return BaseChyz.components[key] ?? null;
    }

    public static getMiddlewares(key: string) {
        return BaseChyz.middlewares[key] ?? null;
    }

    loadModels() {
        const models: Record<string, any> = {};
        const modelsPath = path.resolve(this._controllerpath, "../Models");

        if (fs.existsSync(modelsPath)) {
            if (!BaseChyz.getComponent("db")) {
                BaseChyz.debug("Skipping Sequelize auto-model loading because no 'db' component is configured.");
                return;
            }
            fs.readdirSync(modelsPath).forEach((file: string) => {
                if (file !== "index.ts" && file !== "index.js" && !file.endsWith(".d.ts") && !file.endsWith(".map")) {
                    const modelModule = require(path.join(modelsPath, file));
                    const baseName = file.split(".")[0];
                    const className = baseName + "Class";
                    const TargetClass = modelModule[className] || modelModule[baseName];
                    if (TargetClass) {
                        models[baseName] = new TargetClass();
                    }
                }
            });

            ModelManager._register(models);

            for (const key of Object.keys(models)) {
                if (typeof ModelManager[key]?.init === "function") {
                    ModelManager[key].init();
                }
            }
        } else {
            BaseChyz.debug("Models folder not found at", modelsPath);
        }
    }

    /**
     * Unified, adapter-agnostic controller action execution pipeline:
     * 1. Prepare request-scoped WebUser context
     * 2. Run CWebController.beforeAction (ActionFilters: AuthMethod -> AccessControl)
     * 3. Execute controller action method
     * 4. Run CWebController.afterAction
     * 5. Auto-serialize return value if response was not already sent
     */
    public async executePipeline(
        req: Request,
        res: Response,
        next: NextFunction,
        instance: CWebController,
        route: RouteDefinition
    ): Promise<void> {
        const normalizedActionId = (route.path === "/" || route.path === "")
            ? instance.defaultAction
            : route.path.replace(/^\/+/, "");

        const routeContext: RouteDefinition = {
            ...route,
            id: normalizedActionId
        };

        // Ensure isolated request-scoped WebUser
        const appUser = BaseChyz.getComponent("user");
        if (appUser && typeof appUser.createRequestScopedUser === "function" && !(req as any).user) {
            (req as any).user = appUser.createRequestScopedUser();
        }

        try {
            BaseChyz.debug(`${instance.id}/${routeContext.id} -> beforeAction`);
            const allowed = await instance.beforeAction(routeContext, req, res);
            if (allowed === false || BaseChyz.adapter.isHeadersSent(res)) {
                return;
            }

            BaseChyz.debug(`${instance.id}/${routeContext.id} -> action (${routeContext.methodName})`);
            const result = await (instance as any)[routeContext.methodName](req, res, next);

            BaseChyz.debug(`${instance.id}/${routeContext.id} -> afterAction`);
            await instance.afterAction(routeContext, req, res, result);

            if (!BaseChyz.adapter.isHeadersSent(res) && result !== undefined && result !== res) {
                BaseChyz.adapter.sendJson(res, 200, result);
            }
        } catch (e: any) {
            this.handlePipelineError(e, res);
        }
    }

    protected handlePipelineError(e: any, res: Response): void {
        BaseChyz.error(e);
        if (BaseChyz.adapter.isHeadersSent(res)) {
            return;
        }
        if (e instanceof BaseError) {
            BaseChyz.adapter.sendJson(res, e.statusCode || 500, e.toJSON());
        } else {
            BaseChyz.adapter.sendJson(res, 500, {
                success: false,
                code: 500,
                message: e?.message || String(e)
            });
        }
    }

    // Legacy middleware wrappers retained for backward compatibility
    async beforeMiddleware(req: Request, res: Response, next: NextFunction, instance: CWebController, route: RouteDefinition) {
        try {
            const allowed = await instance.beforeAction(route, req, res);
            if (allowed !== false && !BaseChyz.adapter.isHeadersSent(res)) {
                next();
            }
        } catch (e) {
            this.handlePipelineError(e, res);
        }
    }

    async responseHandler(req: Request, res: Response, next: NextFunction, instance: CWebController, route: RouteDefinition) {
        try {
            await (instance as any)[route.methodName](req, res, next);
            next();
        } catch (e) {
            this.handlePipelineError(e, res);
        }
    }

    async afterMiddleware(req: Request, res: Response, _next: NextFunction, instance: CWebController, route: RouteDefinition) {
        try {
            await instance.afterAction(route, req, res);
        } catch (e) {
            this.handlePipelineError(e, res);
        }
    }

    async loadController() {
        if (!fs.existsSync(this._controllerpath)) {
            BaseChyz.warn(`Controller directory not found: ${this._controllerpath}`);
            return;
        }

        const files = fs.readdirSync(this._controllerpath).filter(
            (f) => (f.endsWith(".ts") || f.endsWith(".js")) && !f.endsWith(".d.ts") && !f.endsWith(".map")
        );

        for (const file of files) {
            const fullFilePath = path.resolve(this._controllerpath, file);
            let controllerModule = await import(fullFilePath);
            const baseName = file.replace(/\.(ts|js)$/, "");

            let ControllerClass = controllerModule[baseName] || controllerModule.default;
            if (!ControllerClass) {
                throw new InvalidConfigException(BaseChyz.t(`Invalid Controller ${file}`));
            }

            const instance: CWebController = new ControllerClass();
            instance.init();
            BaseChyz.controllers.push(instance);

            const prefixes: string[] =
                Reflect.getMetadata("prefixes", ControllerClass) ||
                [Reflect.getMetadata("prefix", ControllerClass) || ""];
            const routes: Array<RouteDefinition> = Reflect.getMetadata("routes", ControllerClass);

            BaseChyz.debug("Controller load", ControllerClass.name, `(${prefixes.join(", ")})`);

            if (routes) {
                for (const prefix of prefixes) {
                    routes.forEach((route) => {
                        route.id = (route.path === "/" || route.path === "")
                            ? instance.defaultAction
                            : route.path.replace(/^\/+/, "");

                        const normalizedSubPath = route.path.startsWith("/") ? route.path : `/${route.path}`;
                        const fullPath = `${prefix}${normalizedSubPath}`.replace(/\/+/g, "/") || "/";

                        const routeMiddlewares =
                            Reflect.getMetadata(ControllerDecoratorParams.Middleware, instance, route.methodName) ||
                            Reflect.getMetadata(ControllerDecoratorParams.Middleware, ControllerClass.prototype, route.methodName) ||
                            [];

                        BaseChyz.debug(`Register Route [${route.requestMethod.toUpperCase()}]`, fullPath);

                        BaseChyz.adapter.registerRoute(
                            route.requestMethod,
                            fullPath,
                            (req: Request, res: Response, next: NextFunction) =>
                                this.executePipeline(req, res, next, instance, route),
                            routeMiddlewares
                        );
                    });
                }
            }
        }
    }

    public middleware() {
        if (this.config.staticFilePath) {
            BaseChyz.info("Static file path", this.config.staticFilePath);
        }

        BaseChyz.adapter.initMiddleware({
            staticFilePath: this.config.staticFilePath,
            middlewares: BaseChyz.middlewares
        });

        BaseChyz.EventEmitter.emit(CEvents.ON_MIDDLEWARE, this);
    }

    public Start(callback?: () => void) {
        BaseChyz.info(`HTTP Server (${BaseChyz.adapter.name}) Starting...`);
        BaseChyz.EventEmitter.emit(CEvents.ON_BEFORE_START, this);

        const protocol = this.config?.ssl ? "https" : "http";
        BaseChyz.httpServer = BaseChyz.adapter.listen(this._port, this.config?.ssl, () => {
            BaseChyz.info(`HTTP Server (${BaseChyz.adapter.name}) Started`);
            BaseChyz.info(`Listen Port ${this._port}`);
            BaseChyz.info(`${protocol}://localhost:${this._port}`);
            BaseChyz.info(`${protocol}://${ip.address()}:${this._port}`);
            BaseChyz.EventEmitter.emit(CEvents.ON_START, this);
            if (callback) callback();
        });

        return this;
    }

    public async Stop(): Promise<void> {
        await BaseChyz.adapter.close();
    }
}
