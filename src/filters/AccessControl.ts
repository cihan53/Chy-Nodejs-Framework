/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
import { Request, Response, BaseChyz } from "../index";
import { ForbiddenHttpException, ActionFilter } from "../base";
import { AccessRule } from "./AccessRule";
import { WebUser } from "../web/WebUser";
import { Utils } from "../requiments/Utils";

export class AccessControl extends ActionFilter {

    public user: WebUser | any = null;
    public rules: any[] = [];
    public denyCallback: ((rule: AccessRule | null, action: any, request: Request, response: Response) => any) | null = null;

    public init() {
        super.init();

        if (this.user == undefined) {
            const appUser = BaseChyz.getComponent("user");
            this.user = appUser instanceof WebUser ? appUser.createRequestScopedUser() : new WebUser();
        }

        if (Array.isArray(this.rules)) {
            this.rules.forEach((rule: any, index: number) => {
                if (rule && !(rule instanceof AccessRule) && rule === Object(rule)) {
                    this.rules[index] = Utils.createObject(new AccessRule(), rule);
                }
            });
        }
    }

    public async beforeAction(action: any, request: Request, res: Response): Promise<boolean> {
        let user: WebUser = (request as any).user;
        if (!user) {
            const appUser = BaseChyz.getComponent("user");
            user = appUser instanceof WebUser ? appUser.createRequestScopedUser() : (this.user ?? new WebUser());
            (request as any).user = user;
        }

        if ((request as any).identity !== undefined) {
            user.identity = (request as any).identity;
        }

        for (const rule of this.rules) {
            const allow = await rule.allows(action, user, request);

            if (allow === true) {
                return true;
            } else if (allow === false) {
                if (typeof rule.denyCallback === "function") {
                    await rule.denyCallback.call(rule, rule, action, request, res);
                } else if (typeof this.denyCallback === "function") {
                    await this.denyCallback.call(this, rule, action, request, res);
                } else {
                    this.denyAccess(user);
                }
                return false;
            }
        }

        if (typeof this.denyCallback === "function") {
            await this.denyCallback.call(this, null, action, request, res);
        } else {
            this.denyAccess(user);
        }

        return false;
    }

    public denyAccess(user: WebUser) {
        if (user != undefined && user.getIsGuest()) {
            user.loginRequired();
        } else {
            throw new ForbiddenHttpException(BaseChyz.t("You are not allowed to perform this action."));
        }
    }
}
