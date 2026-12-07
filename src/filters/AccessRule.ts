/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
import { WebUser } from "../web/WebUser";
import { ActionFilter, Component, InvalidConfigException } from "../base";
import { Request, Response } from "express";
import { Utils } from "../requiments/Utils";
import BaseChyz from "../BaseChyz";

export class AccessRule extends Component {

    /**
     * @var boolean whether this is an 'allow' rule or 'deny' rule.
     */
    public allow: boolean = true;

    /**
     * @var string[] list of action IDs or method names that this rule applies to.
     * If not set or empty, it means this rule applies to all actions.
     */
    public actions: string[] = [];

    /**
     * Backward-compatible alias in case config specifies `action` instead of `actions`.
     */
    public action?: string[];

    /**
     * @var string[] list of the controller IDs that this rule applies to.
     */
    public controllers: string[] = [];

    /**
     * @var string[] list of roles that this rule applies to.
     * - `?`: matches a guest user (not authenticated yet)
     * - `@`: matches an authenticated user
     */
    public roles: string[] = [];

    /**
     * @var string[] list of RBAC permissions that this rule applies to.
     */
    public permissions: string[] = [];

    /**
     * @var Record<string, any> | ((rule: AccessRule, request: Request, action: any) => any)
     * Parameters to pass to the `WebUser.can()` function for evaluating user permissions.
     */
    public roleParams: any = {};

    /**
     * @var string[] list of user IP addresses that this rule applies to.
     */
    public ips: string[] = [];

    /**
     * @var string[] list of request methods (e.g. ['GET', 'POST']) that this rule applies to.
     */
    public verbs: string[] = [];

    /**
     * @var ((rule: AccessRule, action: any, request: Request) => Promise<boolean> | boolean) | null
     * Custom callback to determine if this rule should be applied.
     */
    public matchCallback: ((rule: AccessRule, action: any, request: Request) => Promise<boolean> | boolean) | null = null;

    /**
     * @var ((rule: AccessRule, action: any, request: Request, response: Response) => any) | null
     * Custom callback invoked when this specific rule denies access.
     */
    public denyCallback: ((rule: AccessRule, action: any, request: Request, response: Response) => any) | null = null;

    public async allows(action: any, user: WebUser, request: Request): Promise<boolean | null> {
        if (
            this.matchAction(action) &&
            await this.matchRole(user, request, action) &&
            this.matchIP(this.extractUserIp(request)) &&
            this.matchVerb(BaseChyz.adapter.getMethod(request)) &&
            this.matchController(action?.controller) &&
            await this.matchCustom(action, request)
        ) {
            return this.allow ? true : false;
        }

        return null;
    }

    protected extractUserIp(request: Request): string {
        return BaseChyz.adapter.getIp(request);
    }

    protected matchAction(action: any): boolean {
        const actionList = !Utils.isEmpty(this.actions) ? this.actions : (this.action || []);
        if (Utils.isEmpty(actionList)) {
            return true;
        }
        for (const pattern of actionList) {
            if (ActionFilter.matchesActionPattern(action, pattern)) {
                return true;
            }
        }
        return false;
    }

    protected matchController(controller: any): boolean {
        if (Utils.isEmpty(this.controllers)) {
            return true;
        }
        if (!controller || !controller.id) {
            return false;
        }
        for (const pattern of this.controllers) {
            if (pattern === controller.id || Utils.matchWildcard(pattern, controller.id)) {
                return true;
            }
        }
        return false;
    }

    protected matchIP(ip: string): boolean {
        if (Utils.isEmpty(this.ips)) {
            return true;
        }
        for (const ruleIp of this.ips) {
            if (ruleIp === "*" || ruleIp === ip || Utils.matchWildcard(ruleIp, ip)) {
                return true;
            }
        }
        return false;
    }

    protected matchVerb(verb: string): boolean {
        if (Utils.isEmpty(this.verbs)) {
            return true;
        }
        const upperVerb = String(verb || "").toUpperCase();
        return this.verbs.some((v: string) => String(v).toUpperCase() === upperVerb);
    }

    protected async matchCustom(action: any, request: Request): Promise<boolean> {
        if (typeof this.matchCallback !== "function") {
            return true;
        }
        return Boolean(await this.matchCallback.call(this, this, action, request));
    }

    protected async matchRole(user: WebUser, request: Request, action: any): Promise<boolean> {
        const roleList = Array.isArray(this.roles) ? this.roles : [];
        const permList = Array.isArray(this.permissions) ? this.permissions : [];
        const items = [...roleList, ...permList];

        if (Utils.isEmpty(items)) {
            return true;
        }

        if (!user) {
            throw new InvalidConfigException("The user application component must be available to specify roles in AccessRule.");
        }

        let evaluatedParams: any = undefined;

        for (const item of items) {
            if (item === "?") {
                if (user.getIsGuest()) {
                    return true;
                }
            } else if (item === "@") {
                if (!user.getIsGuest()) {
                    return true;
                }
            } else {
                if (evaluatedParams === undefined) {
                    if (typeof this.roleParams === "function") {
                        evaluatedParams = await this.roleParams.call(this, this, request, action);
                    } else if (!Utils.isEmpty(this.roleParams)) {
                        evaluatedParams = this.roleParams;
                    } else {
                        evaluatedParams = {};
                    }
                }

                if (await user.can(item, evaluatedParams)) {
                    return true;
                }
            }
        }

        return false;
    }
}
