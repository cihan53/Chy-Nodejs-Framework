/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { IdentityInterface } from "../../src/web/IdentityInterface";
import { BaseChyz } from "../../src";

const JsonWebToken = require("jsonwebtoken");

export interface DemoUserRecord {
    id: number;
    name: string;
    username: string;
    password: string;
    email: string;
    authkey: string;
    status: string;
}

export const DEMO_USERS: DemoUserRecord[] = [
    {
        id: 1,
        name: "Sistem Yöneticisi",
        username: "admin",
        password: "password123",
        email: "admin@chy.com.tr",
        authkey: "chyz-secret-key-admin",
        status: "active"
    },
    {
        id: 2,
        name: "Ali Yazar",
        username: "ali",
        password: "password123",
        email: "ali@chy.com.tr",
        authkey: "chyz-secret-key-ali",
        status: "active"
    },
    {
        id: 3,
        name: "Veli Yazar",
        username: "veli",
        password: "password123",
        email: "veli@chy.com.tr",
        authkey: "chyz-secret-key-veli",
        status: "active"
    },
    {
        id: 4,
        name: "Okuyucu Kullanıcı",
        username: "reader",
        password: "password123",
        email: "reader@chy.com.tr",
        authkey: "chyz-secret-key-reader",
        status: "active"
    }
];

export class User implements IdentityInterface {
    public id!: number;
    public name!: string;
    public username!: string;
    public email!: string;
    public authkey!: string;
    public status!: string;

    constructor(record?: Partial<DemoUserRecord>) {
        if (record) {
            Object.assign(this, record);
        }
    }

    public static findByUsername(username: string): DemoUserRecord | null {
        return DEMO_USERS.find(u => u.username === username) ?? null;
    }

    public static findById(id: number): DemoUserRecord | null {
        return DEMO_USERS.find(u => u.id === Number(id)) ?? null;
    }

    public static issueToken(user: DemoUserRecord, extraPayload: Record<string, any> = {}): string {
        return JsonWebToken.sign(
            {
                user: user.id,
                username: user.username,
                ...extraPayload
            },
            user.authkey,
            { expiresIn: "2h" }
        );
    }

    public findIdentity(id: number): User | null {
        const found = User.findById(id);
        return found ? new User(found) : null;
    }

    public getId(): number {
        return this.id;
    }

    public getAuthKey(): string {
        return this.authkey;
    }

    public validateAuthKey(authKey: string): boolean {
        return this.authkey === authKey;
    }

    public async can(permissionName: string, params: any = {}, allowCaching = true): Promise<boolean | null> {
        const authManager = BaseChyz.getComponent("authManager");
        if (!authManager) return false;
        return authManager.checkAccess(this.id, permissionName, params);
    }

    public async findIdentityByAccessToken(token: any, _type: string): Promise<User | null> {
        const decoded = JsonWebToken.decode(token, { complete: true });
        if (!decoded?.payload?.user) {
            return null;
        }

        const record = User.findById(Number(decoded.payload.user));
        if (record) {
            try {
                JsonWebToken.verify(token, record.authkey);
                return new User(record);
            } catch (err: any) {
                BaseChyz.debug("FindIdentityByAccessToken verify failed:", err?.message);
                return null;
            }
        }
        return null;
    }
}
