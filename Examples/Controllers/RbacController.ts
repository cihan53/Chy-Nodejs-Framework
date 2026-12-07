/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import {
    AccessControl,
    AuthManager,
    BadRequestHttpException,
    BaseChyz,
    controller,
    CWebController,
    get,
    JwtHttpBearerAuth,
    post,
    Request,
    Response,
    UnauthorizedHttpException
} from "../../src";
import { User } from "../Models/User";

@controller("/api/rbac")
export class RbacController extends CWebController {

    public behaviors(): any[] {
        return [
            {
                authenticator: {
                    class: JwtHttpBearerAuth,
                    except: ["login", "hierarchy"]
                },
                access: {
                    class: AccessControl,
                    rules: [
                        {
                            allow: true,
                            actions: ["login", "hierarchy"],
                            roles: ["?", "@"]
                        },
                        {
                            allow: true,
                            actions: ["me"],
                            roles: ["@"]
                        },
                        {
                            allow: true,
                            actions: ["assignRole", "revokeRole"],
                            permissions: ["manageRbac"],
                            verbs: ["POST"]
                        }
                    ]
                }
            }
        ];
    }

    @post("/login")
    public async login(req: Request, _res: Response) {
        const { username, password } = req.body || {};
        if (!username || !password) {
            throw new BadRequestHttpException("Username and password are required.");
        }

        const user = User.findByUsername(username);
        if (!user || user.password !== password) {
            throw new UnauthorizedHttpException("Invalid username or password.");
        }

        const authManager: AuthManager = BaseChyz.getComponent("authManager");
        const roles = await authManager.getRolesByUser(user.id);
        const permissions = await authManager.getPermissionsByUser(user.id);

        const token = User.issueToken(user, {
            roles: Object.keys(roles),
            permissions: Object.keys(permissions)
        });

        return {
            success: true,
            token,
            user: {
                id: user.id,
                username: user.username,
                name: user.name,
                roles: Object.keys(roles),
                permissions: Object.keys(permissions)
            }
        };
    }

    @get("/me")
    public async me(req: Request, _res: Response) {
        const identity = (req as any).identity;
        const authManager: AuthManager = BaseChyz.getComponent("authManager");
        const roles = await authManager.getRolesByUser(identity.getId());
        const permissions = await authManager.getPermissionsByUser(identity.getId());

        return {
            success: true,
            user: {
                id: identity.getId(),
                username: identity.username,
                name: identity.name,
                roles: Object.keys(roles),
                permissions: Object.keys(permissions)
            }
        };
    }

    @get("/hierarchy")
    public async hierarchy(_req: Request, _res: Response) {
        const authManager: AuthManager = BaseChyz.getComponent("authManager");
        const roles = await authManager.getRoles();
        const permissions = await authManager.getPermissions();
        const rules = await authManager.getRules();

        const roleDetails: Record<string, any> = {};
        for (const roleName of Object.keys(roles)) {
            const rolePerms = await authManager.getPermissionsByRole(roleName);
            const childRoles = await authManager.getChildRoles(roleName);
            roleDetails[roleName] = {
                ...roles[roleName],
                childRoles: Object.keys(childRoles).filter(r => r !== roleName),
                permissions: Object.keys(rolePerms)
            };
        }

        return {
            success: true,
            roles: roleDetails,
            permissions,
            rules: Object.keys(rules)
        };
    }

    @post("/assign")
    public async assignRole(req: Request, _res: Response) {
        const { userId, itemName } = req.body || {};
        if (!userId || !itemName) {
            throw new BadRequestHttpException("Both 'userId' and 'itemName' are required.");
        }

        const authManager: AuthManager = BaseChyz.getComponent("authManager");
        const assignment = await authManager.assign(itemName, userId);
        const updatedRoles = await authManager.getRolesByUser(userId);
        const updatedPermissions = await authManager.getPermissionsByUser(userId);

        return {
            success: true,
            assignment,
            roles: Object.keys(updatedRoles),
            permissions: Object.keys(updatedPermissions)
        };
    }

    @post("/revoke")
    public async revokeRole(req: Request, _res: Response) {
        const { userId, itemName } = req.body || {};
        if (!userId || !itemName) {
            throw new BadRequestHttpException("Both 'userId' and 'itemName' are required.");
        }

        const authManager: AuthManager = BaseChyz.getComponent("authManager");
        const revoked = await authManager.revoke(itemName, userId);
        const updatedRoles = await authManager.getRolesByUser(userId);
        const updatedPermissions = await authManager.getPermissionsByUser(userId);

        return {
            success: true,
            revoked,
            roles: Object.keys(updatedRoles),
            permissions: Object.keys(updatedPermissions)
        };
    }
}

export default RbacController;
