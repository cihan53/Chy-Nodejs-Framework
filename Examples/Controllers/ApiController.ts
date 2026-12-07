/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import {
    AccessControl,
    AuthManager,
    BaseChyz,
    controller,
    CWebController,
    ForbiddenHttpException,
    get,
    JwtHttpBearerAuth,
    post,
    Request,
    Response,
    Utils
} from "../../src/index";
import { User } from "../Models/User";

@controller("/api")
export class ApiController extends CWebController {

    public behaviors(): any[] {
        return [
            {
                authenticator: {
                    class: JwtHttpBearerAuth,
                    except: ["auth/login", "stock", "item", "index"]
                },
                access: {
                    class: AccessControl,
                    rules: [
                        {
                            allow: true,
                            actions: ["auth/login", "stock", "item", "index"],
                            roles: ["?", "@"]
                        },
                        {
                            allow: true,
                            actions: ["ItemSecure", "ItemSecure2"],
                            roles: ["@"]
                        },
                        {
                            allow: true,
                            actions: ["OrderList"],
                            roles: ["admin"]
                        }
                    ]
                }
            }
        ];
    }

    @get("/")
    Index(_req: Request, res: Response) {
        BaseChyz.info("Site Controller Index");
        return res.json({ message: "index sayfası" });
    }

    @get("/item")
    Item(_req: Request, res: Response) {
        BaseChyz.info("Item Controller");
        return res.json({ message: "Item sayfası" });
    }

    @get("/item-secure")
    ItemSecure(_req: Request, res: Response) {
        BaseChyz.info("Item Secure Controller");
        return res.json({ message: "Secure Item sayfası" });
    }

    @get("item-secure-2")
    ItemSecure2(_req: Request, res: Response) {
        BaseChyz.info("ItemSecure2 Controller");
        return res.json({ message: "ItemSecure2 Item sayfası" });
    }

    @get("hello")
    async OrderList(_req: Request, res: Response) {
        BaseChyz.info("order/list");
        return res.json([
            { id: 101, customer: "Chy Bilişim", total: 1250.0 },
            { id: 102, customer: "Antigravity Tech", total: 3400.0 }
        ]);
    }

    @get("stock")
    async StockList(_req: Request, res: Response) {
        return res.json([
            { id: 1, sku: "CHYZ-01", stock: 45 },
            { id: 2, sku: "CHYZ-02", stock: 12 }
        ]);
    }

    @post("auth/login")
    async login(req: Request, res: Response) {
        const username = req.body?.username;
        const password = req.body?.password;
        const user = User.findByUsername(username);

        if (user && user.password === password) {
            const authManager: AuthManager = BaseChyz.getComponent("authManager");
            const userPermissions = await authManager.getPermissionsByUser(user.id);
            const rolesByUser = await authManager.getRolesByUser(user.id);

            if (Utils.isEmpty(rolesByUser)) {
                throw new ForbiddenHttpException(BaseChyz.t("You are not allowed to perform this action."));
            }

            const token = User.issueToken(user, {
                role: Object.keys(rolesByUser),
                permissions: Object.keys(userPermissions),
                platform: Object.keys(rolesByUser)[0]?.toLowerCase() || "guest"
            });

            return res.json({ token });
        }

        throw new ForbiddenHttpException(BaseChyz.t("You are not allowed to perform this action."));
    }
}

export default ApiController;
