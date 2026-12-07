/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
import BaseChyz from "../../BaseChyz";
import { HttpBearerAuth } from "./HttpBearerAuth";
import { InvalidConfigException } from "../../base";
import { Response, Request } from "express";
import { WebUser } from "../../web/WebUser";

const JsonWebToken = require("jsonwebtoken");

export class JwtHttpBearerAuth extends HttpBearerAuth {
    public jwt = "jwt";
    public auth: any = null;

    public init(): void {
        super.init();

        if (!this.pattern) {
            throw new InvalidConfigException("You must provide pattern to use to extract the HTTP authentication value!");
        }

        this.user = BaseChyz.getComponent("user") ?? null;
    }

    public async authenticate(user: WebUser, request: Request, response: Response) {
        let authHeader = this.getHeaderByKey(request.headers, this.header);
        if (authHeader == null || (authHeader = this.patternCheck(authHeader, this.pattern)) == null) {
            return null;
        }

        let identity = null;
        let token = null;

        try {
            token = JsonWebToken.decode(authHeader[1], { complete: true });
            if (!token) {
                BaseChyz.warning("Your request was made with invalid or expired JSON Web Token.");
                this.fail(response);
            }
        } catch (_e) {
            BaseChyz.warning("Your request was made with invalid or expired JSON Web Token.", authHeader, BaseChyz.adapter.getPath(request));
            this.fail(response);
        }

        if (token !== null) {
            if (this.auth != null) {
                identity = await this.auth(authHeader[1], user, request, response);
                if (identity) {
                    user.login(identity);
                }
            } else {
                identity = await user.loginByAccessToken(authHeader[1], "JwtHttpBearerAuth");
            }
        }

        if (identity == null) {
            this.fail(response);
        }

        return identity;
    }

    public fail(response: Response): void {
        this.challenge(response);
        this.handleFailure(response);
    }
}
