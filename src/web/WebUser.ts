/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
import BaseChyz from "../BaseChyz";
import { Component } from "../base/Component";
import { ForbiddenHttpException } from "../base/ForbiddenHttpException";
import { InvalidConfigException } from "../base/InvalidConfigException";
import { IdentityInterface } from "./IdentityInterface";
import { Utils } from "../requiments/Utils";
import { AuthManager } from "../rbac/AuthManager";

export class WebUser extends Component {

    /**
     * @var any the class constructor or instance of the [[identity]] object.
     */
    public identityClass: any = null;
    private _identity: any = null;
    private _access: Record<string, boolean> = {};

    /**
     * @var AuthManager|null The access checker object to use for checking access.
     * If not set the application auth manager will be used.
     */
    public accessChecker: any = null;

    get identity(): any {
        return this._identity;
    }

    set identity(value: any) {
        this._identity = value ?? null;
        this._access = {};
    }

    public init() {
        super.init();

        if (this.identityClass == null) {
            throw new InvalidConfigException("User::identityClass must be set.");
        }

        if (typeof this.identityClass === "function") {
            this.identityClass = new this.identityClass();
        }
    }

    /**
     * Creates an isolated request-scoped WebUser instance so concurrent requests
     * do not overwrite each other's identity or permission cache.
     */
    public createRequestScopedUser(): WebUser {
        const scoped = new WebUser();
        scoped.identityClass = this.identityClass;
        scoped.accessChecker = this.accessChecker;
        scoped.identity = null;
        return scoped;
    }

    public getIsGuest(): boolean {
        return this.getIdentity() == null;
    }

    public getIdentity(_autoRenew = true): any {
        return this._identity;
    }

    public loginRequired() {
        throw new ForbiddenHttpException(BaseChyz.t("Login Required"));
    }

    protected regenerateCsrfToken() {
    }

    /**
     * Logs in a user by the given access token.
     */
    public async loginByAccessToken(token: any, type: any = null) {
        const $class = this.identityClass;
        if ($class && typeof $class.findIdentityByAccessToken === "function") {
            const identity = await $class.findIdentityByAccessToken(token, type);
            if (identity && this.login(identity)) {
                return this.identity;
            }
        } else {
            BaseChyz.error("WebUser::findIdentityByAccessToken undefined");
        }
        return null;
    }

    public login(identity: IdentityInterface | any, duration = 0): boolean {
        if (this.beforeLogin(identity, false, duration)) {
            this.identity = identity;
            this.afterLogin(identity, false, duration);
        }
        return !this.getIsGuest();
    }

    public logout(): boolean {
        this.identity = null;
        this._access = {};
        return this.getIsGuest();
    }

    public beforeLogin(_identity: any, _cookieBased: boolean, _duration: number): boolean {
        return true;
    }

    public afterLogin(_identity?: any, _cookieBased?: boolean, _duration?: number) {
    }

    public getId(): any {
        const identity = this.getIdentity();
        if (identity == null) return null;
        if (typeof identity.getId === "function") {
            try {
                const id = identity.getId();
                if (id !== undefined && id !== null) {
                    return id;
                }
            } catch (_e) {
                // fallback to identity.id
            }
        }
        return identity.id ?? null;
    }

    /**
     * Checks if the user can perform the operation as specified by the given permission or role.
     */
    public async can(permissionName: string, params: Record<string, any> | any = {}, allowCaching = true): Promise<boolean> {
        if (allowCaching && Utils.isEmpty(params) && Object.prototype.hasOwnProperty.call(this._access, permissionName)) {
            return this._access[permissionName];
        }

        const accessChecker = this.getAccessChecker();
        if (accessChecker == null) {
            return false;
        }

        const access = Boolean(await accessChecker.checkAccess(this.getId(), permissionName, params));

        if (allowCaching && Utils.isEmpty(params)) {
            this._access[permissionName] = access;
        }

        return access;
    }

    protected getAuthManager(): AuthManager {
        return BaseChyz.getComponent("authManager");
    }

    protected getAccessChecker(): AuthManager {
        return this.accessChecker !== null ? this.accessChecker : this.getAuthManager();
    }
}
