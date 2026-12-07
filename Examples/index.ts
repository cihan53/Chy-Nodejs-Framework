/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
require("dotenv-flow").config();
import path from "path";
import Chyz, { AuthManager, BaseChyz, DbConnection, ExpressAdapter, Logs, ModelManager, WebUser } from "../src";
import { User } from "./Models/User";
import { ProductClass } from "./Models/Product";
import {
    CategoryClass,
    OrderClass,
    OrderItemClass,
    ProductDetailClass,
    ProductSpecClass,
    ProductTagClass,
    TagClass,
    WarehouseClass
} from "./Models/RelationModels";
import { seedRelationalDataset } from "./Controllers/RelationTestController";
import { seedRbacHierarchy } from "./Rbac/rbacSeeder";

async function waitForDatabase(sequelize: any, maxRetries = 15, delayMs = 1500): Promise<void> {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await sequelize.authenticate();
            return;
        } catch (err: any) {
            BaseChyz.warn(`Database connection attempt ${attempt}/${maxRetries} failed: ${err?.message}`);
            if (attempt === maxRetries) throw err;
            await new Promise((r) => setTimeout(r, delayMs));
        }
    }
}

export async function bootstrapExampleApp(port: number = Number(process.env.PORT || 3001)) {
    const useDb = process.env.USE_DB === "true" || process.env.USE_DB === "1";

    const components: Record<string, any> = {
        authManager: {
            class: AuthManager,
            storage: useDb ? "db" : "memory"
        },
        user: {
            class: WebUser,
            identityClass: User
        }
    };

    if (useDb) {
        components.db = {
            class: DbConnection,
            database: process.env.DB_NAME || "chyz_db",
            username: process.env.DB_USER || "chyz_user",
            password: process.env.DB_PASSWORD || "chyz_pass",
            options: {
                host: process.env.DB_HOST || "127.0.0.1",
                port: Number(process.env.DB_PORT || 5432),
                dialect: "postgres",
                logging: (msg: any) => BaseChyz.debug("[SQL]", msg)
            }
        };
    }

    const config = {
        port,
        adapter: new ExpressAdapter(),
        controllerpath: path.resolve(__dirname, "Controllers"),
        logs: new Logs("Examples", require("./log4js.json")),
        staticFilePath: __dirname,
        autoLoadModels: false,
        components
    };

    const server = await Chyz.app(config);
    const authManager: AuthManager = BaseChyz.getComponent("authManager");

    if (useDb) {
        const dbComp = BaseChyz.getComponent("db");
        await waitForDatabase(dbComp.db);

        // Register all Sequelize models first, then initialize relations
        const modelInstances: Record<string, any> = {
            Category: new CategoryClass(),
            Product: new ProductClass(),
            ProductDetail: new ProductDetailClass(),
            ProductSpec: new ProductSpecClass(),
            Tag: new TagClass(),
            ProductTag: new ProductTagClass(),
            Warehouse: new WarehouseClass(),
            Order: new OrderClass(),
            OrderItem: new OrderItemClass()
        };
        ModelManager._register(modelInstances);

        for (const key of Object.keys(modelInstances)) {
            ModelManager[key].init();
        }

        await dbComp.db.sync();
        BaseChyz.info("PostgreSQL tables synchronized (RBAC + Categories/Products/Details/Specs/Tags/Warehouses/Orders/OrderItems).");

        // Seed relational dataset if categories table is empty
        const existingCategories = await ModelManager.Category.model().count();
        if (existingCategories === 0) {
            await seedRelationalDataset();
            BaseChyz.info("Initial relational dataset seeded into PostgreSQL.");
        }
    }

    await seedRbacHierarchy(authManager);

    return server;
}

if (require.main === module) {
    bootstrapExampleApp().then((server) => server.Start());
}
