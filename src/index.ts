/*
 * Copyright (c) 2022-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

declare global {
    interface String {
        tokenReplace(obj: any): string;
    }
}

declare namespace Express {
    export interface Request {
        identity?: any;
        user?: any;
        reqId?: string;
    }
}

import BaseChyz from "./BaseChyz";
import { RestClient } from "./base";

declare module "express-serve-static-core" {
    interface Request {
        identity: any;
        user?: any;
        reqId?: string;
    }
}

String.prototype.tokenReplace = function (obj) {
    let retStr: any = this;
    for (const x in obj) {
        retStr = retStr.replace(new RegExp("\\:" + x, "g"), obj[x]).toString();
    }
    return retStr;
};

const pjson = require("./package.json");
export const Chyz_Version = pjson.version;
const Chyz = new BaseChyz();
export { Request, Response, NextFunction } from "./base/CRequest";
export { RouteDefinition } from "./model/RouteDefinition";
export { WebUser } from "./web/WebUser";
export { IdentityInterface } from "./web/IdentityInterface";
export { BaseChyz, RestClient };
export {
    Logs,
    ActionFilter,
    BaseError,
    Behavior,
    Component,
    Configurable,
    CWebController,
    DbConnection,
    BadRequestHttpException,
    ForbiddenHttpException,
    InvalidConfigException,
    InvalidArgumentException,
    NotFoundHttpException,
    UnauthorizedHttpException,
    DataErrorDbException,
    ValidationHttpException,
    Model,
    ModelManager,
    CEvents
} from "./base";
export * from "./http";
export * from "./filters";
export * from "./filters/auth";
export * from "./rbac";
export * from "./decorator";
export * from "./requiments/Utils";

export default Chyz;
