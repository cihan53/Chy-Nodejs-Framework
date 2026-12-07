/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { ActionFilter } from "../../base";
import { AuthInterface } from "./AuthInterface";
import { UnauthorizedHttpException } from "../../base";
import { WebUser } from "../../web/WebUser";
import { Request, Response } from "express";
import BaseChyz from "../../BaseChyz";
import { Utils } from "../../requiments/Utils";

export abstract class AuthMethod extends ActionFilter implements AuthInterface {

    /**
     * @var WebUser the user object representing the user authentication status.
     */
    public user: WebUser | undefined;

    /**
     * @var Request the current request.
     */
    public request: Request | undefined;

    /**
     * @var Response the response to be sent.
     */
    public response: Response | undefined;

    /**
     * @var string[] list of action IDs or method names that this filter will be applied to,
     * but auth failure will not lead to error (allows optional guest access).
     */
    public optional: string[] = [];

    public async beforeAction(action: any, request: Request, response: Response): Promise<boolean> {
        const reqUser: WebUser = (request as any).user ?? this.user ?? BaseChyz.getComponent("user") ?? new WebUser();
        (request as any).user = reqUser;

        let identity = null;
        try {
            identity = await this.authenticate(reqUser, request, response);
        } catch (err) {
            if (this.isOptional(action)) {
                (request as any).identity = null;
                reqUser.identity = null;
                return true;
            }
            throw err;
        }

        (request as any).identity = identity;
        reqUser.identity = identity;

        if (identity !== null && identity !== undefined) {
            return true;
        }

        if (this.isOptional(action)) {
            return true;
        }

        this.challenge(response);
        this.handleFailure(response);
        return false;
    }

    /**
     * Checks whether authentication is optional for the given action.
     */
    protected isOptional(action: any): boolean {
        if (Utils.isEmpty(this.optional)) {
            return false;
        }
        for (const pattern of this.optional) {
            if (ActionFilter.matchesActionPattern(action, pattern)) {
                return true;
            }
        }
        return false;
    }

    authenticate(_user: WebUser, _request: Request, _response: Response): any {
        return null;
    }

    // @ts-ignore
    challenge(_response: Response): Response {
    }

    // @ts-ignore
    handleFailure(_response: Response): Response {
        throw new UnauthorizedHttpException("Your request was made with invalid credentials.");
    }

    getHeaderByKey(headers: any, findKey: any) {
        if (!headers || !findKey) return null;
        const key = Object.keys(headers).find(k => k.toLowerCase() === findKey.toLowerCase());
        if (key) {
            return headers[key];
        }
        return null;
    }

    patternCheck(headerText: any, pattern: RegExp) {
        if (pattern && typeof headerText === "string") {
            const matches = headerText.match(pattern);
            if (matches && matches.length > 0) {
                return matches;
            }
        }
        return null;
    }
}
