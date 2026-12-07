/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { Component } from "./Component";
import { RouteDefinition } from "../model/RouteDefinition";
import { Request, Response } from "express";
import BaseChyz from "../BaseChyz";
import { CEvents } from "./CEvents";

export class CWebController extends Component {

    /**
     * @var string the ID of this controller.
     */
    public id: string;
    public defaultAction = "index";

    constructor(_config?: any) {
        super();
        this.id = this.constructor.name.replace(/Controller$/i, "").toLowerCase();
    }

    public init() {
        super.init();
    }

    /**
     * This method is invoked right before an action is executed.
     * Returns false if the action should not be executed.
     */
    public async beforeAction(route: RouteDefinition, req: Request, res: Response): Promise<boolean> {
        if (!route.id || route.id === "" || route.id === "/") {
            route.id = this.defaultAction;
        }

        (route as any).controller = this;

        this.ensureBehaviors();
        for (const name of Object.keys(this.getBehaviors)) {
            const filterResult = await this.getBehaviors[name].beforeFilter(route, req, res);
            if (filterResult === false) {
                return false;
            }
        }

        BaseChyz.EventEmitter.emit(CEvents.ON_BEFORE_ACTION, this, req, res);
        return true;
    }

    /**
     * This method is invoked right after an action is executed.
     */
    public async afterAction(action: any, req: Request, res: Response, result?: any): Promise<any> {
        BaseChyz.EventEmitter.emit(CEvents.ON_AFTER_ACTION, this, req, res, result);
        return result;
    }

    /**
     * Checks the privilege of the current user.
     * Should be overridden to check whether the current user has the privilege
     * to run the specified action against the specified data model.
     */
    public async checkAccess(action: any, model: any = null, params: any = {}): Promise<void> {
    }

    /**
     * Send data formatted as JSON.
     */
    public asJson(res: Response, data: any, statusCode = 200) {
        BaseChyz.adapter.sendJson(res, statusCode, data);
        return res;
    }

    /**
     * Send data formatted as XML.
     */
    public asXml(res: Response, xmlContent: string, statusCode = 200) {
        BaseChyz.adapter.send(res, statusCode, xmlContent, "application/xml");
        return res;
    }
}
