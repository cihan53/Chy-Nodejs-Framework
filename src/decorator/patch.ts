/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
// @ts-ignore
import "reflect-metadata";
import { RouteDefinition } from "../model/RouteDefinition";

export const patch = (path: string): MethodDecorator => {
    // @ts-ignore
    return (target, propertyKey: string): void => {
        // @ts-ignore
        if (!Reflect.hasMetadata("routes", target.constructor)) {
            // @ts-ignore
            Reflect.defineMetadata("routes", [], target.constructor);
        }

        // @ts-ignore
        const routes = Reflect.getMetadata("routes", target.constructor) as Array<RouteDefinition>;

        routes.push({
            id: "",
            requestMethod: "patch",
            path,
            methodName: propertyKey
        });

        // @ts-ignore
        Reflect.defineMetadata("routes", routes, target.constructor);
    };
};
