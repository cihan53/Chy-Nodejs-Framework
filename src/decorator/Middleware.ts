import "reflect-metadata";
import { ControllerDecoratorParams } from "./enums/ControllerDecoratorParams";

export type MiddlewareHandler = (req: any, res: any, next: any) => any;

export function Middleware(middlewares: MiddlewareHandler[]): Function {
    return function (target: any, propertyKey: string): void {
        Reflect.defineMetadata(ControllerDecoratorParams.Middleware, middlewares, target, propertyKey);
    };
}
