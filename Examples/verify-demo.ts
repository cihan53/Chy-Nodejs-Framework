/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import assert from "assert";
import axios from "axios";
import { AuthManager, BaseChyz } from "../src";
import { bootstrapExampleApp } from "./index";

const PORT = 3456;
const BASE_URL = `http://127.0.0.1:${PORT}`;

const client = axios.create({
    baseURL: BASE_URL,
    proxy: false,
    validateStatus: () => true // Don't throw on 4xx/5xx so we can assert status codes
});

async function runVerification() {
    const mode = process.env.USE_DB === "true" || process.env.USE_DB === "1" ? "PostgreSQL DB" : "In-Memory";
    console.log(`🚀 Bootstrapping Chyz Example App (ExpressAdapter + Yii RBAC + ${mode})...`);
    const app = await bootstrapExampleApp(PORT);

    await new Promise<void>((resolve) => {
        app.Start(() => resolve());
    });

    try {
        // 1. Guest Access + @Middleware + Multi-prefix (@controller)
        console.log("\n1️⃣  Testing Guest Access, @Middleware & Multi-Prefix (@controller)...");
        const listV1 = await client.get("/api/posts");
        assert.strictEqual(listV1.status, 200, "GET /api/posts should return 200 for guest");
        assert.strictEqual(listV1.headers["x-chyz-pipeline"], "ExpressAdapter", "@Middleware header should be present");
        assert.strictEqual(listV1.data.data.length, 2, "Should return 2 initial posts");

        const listV2 = await client.get("/api/v2/posts");
        assert.strictEqual(listV2.status, 200, "GET /api/v2/posts (second prefix) should return 200");

        const guestCreate = await client.post("/api/posts", { title: "Hack", content: "No token" });
        assert.strictEqual(guestCreate.status, 401, "POST /api/posts without JWT should return 401 Unauthorized");
        console.log("   ✅ Guest access, @Middleware, and multi-prefix verified.");

        // 2. RBAC Hierarchy Inspection
        console.log("\n2️⃣  Testing RBAC Hierarchy Inspection (GET /api/rbac/hierarchy)...");
        const hierarchyRes = await client.get("/api/rbac/hierarchy");
        assert.strictEqual(hierarchyRes.status, 200);
        assert.deepStrictEqual(hierarchyRes.data.rules, ["isAuthor"]);
        assert.ok(hierarchyRes.data.roles.admin, "admin role exists");
        assert.ok(hierarchyRes.data.roles.author, "author role exists");
        assert.ok(hierarchyRes.data.roles.reader, "reader role exists");
        console.log("   ✅ RBAC hierarchy structure verified.");

        // 3. Login for admin, ali (author), veli (author), reader
        console.log("\n3️⃣  Testing JWT Login & Permission Resolution (POST /api/rbac/login)...");
        const loginAdmin = await client.post("/api/rbac/login", { username: "admin", password: "password123" });
        const loginAli = await client.post("/api/rbac/login", { username: "ali", password: "password123" });
        const loginVeli = await client.post("/api/rbac/login", { username: "veli", password: "password123" });
        const loginReader = await client.post("/api/rbac/login", { username: "reader", password: "password123" });

        assert.strictEqual(loginAdmin.status, 200);
        assert.strictEqual(loginAli.status, 200);
        assert.strictEqual(loginVeli.status, 200);
        assert.strictEqual(loginReader.status, 200);

        const adminToken = loginAdmin.data.token;
        const aliToken = loginAli.data.token;
        const readerToken = loginReader.data.token;

        assert.ok(loginAli.data.user.permissions.includes("createPost"), "ali has createPost");
        assert.ok(loginAli.data.user.permissions.includes("updateOwnPost"), "ali has updateOwnPost");
        assert.ok(!loginReader.data.user.permissions.includes("createPost"), "reader does not have createPost");
        console.log("   ✅ JWT issuance and inherited permission resolution verified.");

        // 4. Create Post Permission (reader vs author)
        console.log("\n4️⃣  Testing 'createPost' Permission (reader denied, author allowed)...");
        const readerCreate = await client.post(
            "/api/posts",
            { title: "Reader Post", content: "Should fail" },
            { headers: { Authorization: `Bearer ${readerToken}` } }
        );
        assert.strictEqual(readerCreate.status, 403, "Reader should get 403 Forbidden on POST /api/posts");

        const aliCreate = await client.post(
            "/api/posts",
            { title: "Ali'nin Yeni Yazısı", content: "Yii3 RBAC Node.js üzerinde çalışıyor!" },
            { headers: { Authorization: `Bearer ${aliToken}` } }
        );
        assert.strictEqual(aliCreate.status, 201, "Author (ali) should get 201 Created on POST /api/posts");
        assert.strictEqual(aliCreate.data.data.authorId, 2);
        console.log("   ✅ 'createPost' permission check verified.");

        // 5. Dynamic AuthorRule ('isAuthor') via AccessRule.roleParams
        console.log("\n5️⃣  Testing Dynamic AuthorRule ('isAuthor') on PUT /api/posts/:id...");
        const aliUpdateOwn = await client.put(
            "/api/posts/1",
            { title: "Ali Kendi Yazısını Güncelledi" },
            { headers: { Authorization: `Bearer ${aliToken}` } }
        );
        assert.strictEqual(aliUpdateOwn.status, 200, "Ali should be able to update his own post (#1)");
        assert.strictEqual(aliUpdateOwn.data.data.title, "Ali Kendi Yazısını Güncelledi");

        const aliUpdateOthers = await client.put(
            "/api/posts/2",
            { title: "Ali Veli'nin Yazısını Değiştirmeye Çalışıyor" },
            { headers: { Authorization: `Bearer ${aliToken}` } }
        );
        assert.strictEqual(aliUpdateOthers.status, 403, "Ali must get 403 Forbidden when updating Veli's post (#2)");

        const adminUpdateOthers = await client.put(
            "/api/posts/2",
            { title: "Admin Veli'nin Yazısını Düzenledi" },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(adminUpdateOthers.status, 200, "Admin should be able to update any post (#2)");
        console.log("   ✅ Dynamic AuthorRule ('isAuthor') & roleParams closure verified.");

        // 6. Dynamic Assign & Revoke at Runtime + Cache Invalidation
        console.log("\n6️⃣  Testing Runtime RBAC assign() / revoke() & Cache Invalidation...");
        const aliDeleteBefore = await client.delete("/api/posts/3", {
            headers: { Authorization: `Bearer ${aliToken}` }
        });
        assert.strictEqual(aliDeleteBefore.status, 403, "Ali cannot delete posts initially");

        const assignRes = await client.post(
            "/api/rbac/assign",
            { userId: 2, itemName: "deletePost" },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(assignRes.status, 200);
        assert.ok(assignRes.data.permissions.includes("deletePost"));

        const aliDeleteAfterAssign = await client.delete("/api/posts/3", {
            headers: { Authorization: `Bearer ${aliToken}` }
        });
        assert.strictEqual(aliDeleteAfterAssign.status, 200, "Ali can delete post after runtime assign()");

        const revokeRes = await client.post(
            "/api/rbac/revoke",
            { userId: 2, itemName: "deletePost" },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(revokeRes.status, 200);

        const aliDeleteAfterRevoke = await client.delete("/api/posts/1", {
            headers: { Authorization: `Bearer ${aliToken}` }
        });
        assert.strictEqual(aliDeleteAfterRevoke.status, 403, "Ali is denied delete after runtime revoke()");
        console.log("   ✅ Runtime assign(), revoke(), and cache invalidation verified.");

        // 7. RBAC Graph Constraints (Loop Detection & Permission->Role Prevention)
        console.log("\n7️⃣  Testing NIST RBAC Constraints (detectLoop & canAddChild)...");
        const authManager: AuthManager = BaseChyz.getComponent("authManager");

        const canAddLoop = await authManager.canAddChild("reader", "admin");
        assert.strictEqual(canAddLoop, false, "canAddChild('reader', 'admin') must return false due to loop");

        let loopErrorThrown = false;
        try {
            await authManager.addChild("reader", "admin");
        } catch (err: any) {
            loopErrorThrown = err.message.includes("loop");
        }
        assert.strictEqual(loopErrorThrown, true, "addChild('reader', 'admin') must throw loop exception");

        const canPermHaveRole = await authManager.canAddChild("viewPost", "reader");
        assert.strictEqual(canPermHaveRole, false, "A Permission cannot have a Role as a child");
        console.log("   ✅ Loop detection and Permission->Role constraints verified.");

        // 8. Model CRUD & Bulk Operations (SELECT, INSERT, BULK INSERT, UPDATE, DELETE, BULK DELETE)
        console.log("\n8️⃣  Testing Model CRUD & Bulk Operations (/api/products)...");
        // Reader can SELECT products
        const readerListProducts = await client.get("/api/products?limit=10&offset=0", {
            headers: { Authorization: `Bearer ${readerToken}` }
        });
        assert.strictEqual(readerListProducts.status, 200, "Reader should be able to list products (viewProducts)");
        assert.ok(readerListProducts.data.count >= 2, "Should have at least 2 seeded products");

        // Reader cannot INSERT products (403)
        const readerCreateProduct = await client.post(
            "/api/products",
            { Product: { name: "Forbidden Item", sku: "NO-01", price: 10, stock: 1 } },
            { headers: { Authorization: `Bearer ${readerToken}` } }
        );
        assert.strictEqual(readerCreateProduct.status, 403, "Reader must get 403 Forbidden on POST /api/products");

        // Admin single INSERT with Yii-style load() + save()
        const adminCreateProduct = await client.post(
            "/api/products",
            { Product: { name: "Single Product", sku: "SKU-SINGLE-01", category: "hardware", price: 99.5, stock: 15 } },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(adminCreateProduct.status, 201, "Admin should create product (201)");
        const createdProductId = adminCreateProduct.data.data.id;
        assert.ok(createdProductId, "Created product should have an id");

        // Product Stats (count, exists, sum, min, max) & single SELECT (findByPk)
        const statsRes = await client.get("/api/products/stats", {
            headers: { Authorization: `Bearer ${readerToken}` }
        });
        assert.strictEqual(statsRes.status, 200, "GET /api/products/stats should return 200");
        assert.strictEqual(statsRes.data.stats.hasItems, true, "hasItems should be true");
        assert.ok(statsRes.data.stats.count >= 3, "count should be at least 3");
        assert.ok(statsRes.data.stats.totalStock > 0, "totalStock should be positive");

        const singleViewRes = await client.get(`/api/products/${createdProductId}`, {
            headers: { Authorization: `Bearer ${readerToken}` }
        });
        assert.strictEqual(singleViewRes.status, 200, "GET /api/products/:id should return 200");
        assert.strictEqual(singleViewRes.data.data.sku, "SKU-SINGLE-01");

        // Admin UPDATE
        const adminUpdateProduct = await client.put(
            `/api/products/${createdProductId}`,
            { Product: { price: 129.9, stock: 25 } },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(adminUpdateProduct.status, 200, "Admin should update product (200)");
        assert.strictEqual(adminUpdateProduct.data.data.stock, 25);

        // Admin BULK INSERT
        const bulkInsertRes = await client.post(
            "/api/products/bulk",
            {
                items: [
                    { name: "Bulk Item A", sku: "BLK-A", category: "bulk-cat", price: 10, stock: 5 },
                    { name: "Bulk Item B", sku: "BLK-B", category: "bulk-cat", price: 20, stock: 8 },
                    { name: "Bulk Item C", sku: "BLK-C", category: "bulk-cat", price: 30, stock: 12 }
                ]
            },
            { headers: { Authorization: `Bearer ${adminToken}` } }
        );
        assert.strictEqual(bulkInsertRes.status, 201, "Admin should bulk insert products (201)");
        assert.strictEqual(bulkInsertRes.data.insertedCount, 3, "Should insert 3 items");
        const bulkIds = bulkInsertRes.data.data.map((i: any) => i.id);

        // SELECT with category filter
        const filteredRes = await client.get("/api/products?category=bulk-cat", {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.strictEqual(filteredRes.status, 200);
        assert.strictEqual(filteredRes.data.count, 3, "Category filter should return 3 bulk-inserted products");

        // Single DELETE
        const singleDelRes = await client.delete(`/api/products/${createdProductId}`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.strictEqual(singleDelRes.status, 200, "Admin should delete single product (200)");

        // BULK DELETE
        const bulkDelRes = await client.delete("/api/products/bulk", {
            headers: { Authorization: `Bearer ${adminToken}` },
            data: { ids: bulkIds }
        });
        assert.strictEqual(bulkDelRes.status, 200, "Admin should bulk delete products (200)");
        assert.strictEqual(bulkDelRes.data.deletedCount, 3, "Should delete all 3 bulk items");

        console.log("   ✅ Model SELECT, STATS, INSERT, BULK INSERT, UPDATE, DELETE, BULK DELETE verified.");

        // 8b. Verify Framework-Agnostic Adapter Helper Contract
        assert.strictEqual(BaseChyz.adapter.name, "express", "Active adapter should be express");
        assert.strictEqual(
            BaseChyz.adapter.getMethod({ method: "post" }),
            "POST",
            "Adapter getMethod() should normalize HTTP verbs"
        );
        assert.strictEqual(
            BaseChyz.adapter.getPath({ path: "/api/products/stats" }),
            "/api/products/stats",
            "Adapter getPath() should extract path"
        );
        assert.strictEqual(
            BaseChyz.adapter.getHeader({ headers: { "X-Custom-Key": "ok" } }, "x-custom-key"),
            "ok",
            "Adapter getHeader() should perform case-insensitive lookup"
        );
        assert.strictEqual(
            BaseChyz.adapter.getIp({ headers: { "x-forwarded-for": "10.0.0.5:1234, 10.0.0.1" } }),
            "10.0.0.5",
            "Adapter getIp() should parse x-forwarded-for"
        );
        console.log("   ✅ IHttpAdapter contract helpers verified.");

        // 9. Comprehensive ORM Relations & Custom SQL Query (when USE_DB=true / PostgreSQL)
        if (process.env.USE_DB === "true" || process.env.USE_DB === "1") {
            console.log("\n9️⃣  Testing ORM Relations (1:1, 1:N, N:1, N:N, 1:1:N, 1:N:N, N:1:N, 3-Table Pivot) & Custom SQL...");
            const authHeader = { headers: { Authorization: `Bearer ${adminToken}` } };

            const seedRes = await client.post("/api/relations/seed", {}, authHeader);
            assert.strictEqual(seedRes.status, 200, "POST /api/relations/seed should succeed");

            const r1to1 = await client.get("/api/relations/one-to-one", authHeader);
            assert.strictEqual(r1to1.status, 200);
            assert.ok(r1to1.data.data[0].detail.manufacturer, "1:1 Product -> ProductDetail should be populated");

            const r1toN = await client.get("/api/relations/one-to-many", authHeader);
            assert.strictEqual(r1toN.status, 200);
            assert.ok(r1toN.data.data[0].products.length >= 1, "1:N Category -> Product[] should be populated");

            const rNto1 = await client.get("/api/relations/many-to-one", authHeader);
            assert.strictEqual(rNto1.status, 200);
            assert.ok(rNto1.data.data[0].categoryInfo.name, "N:1 Product -> Category should be populated");

            const rNtoN = await client.get("/api/relations/many-to-many", authHeader);
            assert.strictEqual(rNtoN.status, 200);
            assert.ok(rNtoN.data.data[0].tags.length >= 1, "N:N Product <-> Tag should be populated");

            const r11N = await client.get("/api/relations/one-to-one-to-many", authHeader);
            assert.strictEqual(r11N.status, 200);
            assert.ok(r11N.data.data[0].detail.specs.length >= 2, "1:1:N Product -> ProductDetail -> ProductSpec[] should be populated");

            const r1NN = await client.get("/api/relations/one-to-many-to-many", authHeader);
            assert.strictEqual(r1NN.status, 200);
            assert.ok(r1NN.data.data[0].products[0].tags.length >= 1, "1:N:N Category -> Product[] -> Tag[] should be populated");

            const rN1N = await client.get("/api/relations/many-to-one-to-many", authHeader);
            assert.strictEqual(rN1N.status, 200);
            assert.ok(rN1N.data.orderItemToProductTags[0].product.tags.length >= 1, "N:1:N OrderItem -> Product -> Tag[] should be populated");
            assert.ok(rN1N.data.productToCategorySiblings[0].categoryInfo.products.length >= 1, "N:1:N Product -> Category -> Product[] should be populated");

            const rPivot3 = await client.get("/api/relations/three-table-pivot", authHeader);
            assert.strictEqual(rPivot3.status, 200);
            assert.ok(rPivot3.data.ordersWithPivot[0].items[0].product.name, "3-Table Pivot Order -> OrderItem -> Product");
            assert.ok(rPivot3.data.ordersWithPivot[0].items[0].warehouse.city, "3-Table Pivot Order -> OrderItem -> Warehouse");

            const rCustomSql = await client.get("/api/relations/custom-query?minTotal=500&city=Istanbul", authHeader);
            assert.strictEqual(rCustomSql.status, 200);
            assert.ok(rCustomSql.data.count >= 2, "Custom SQL 5-table JOIN should return Istanbul rows >= 500");
            assert.strictEqual(rCustomSql.data.rows[0].warehouse_city, "Istanbul");

            const rRollback = await client.post("/api/relations/transaction-rollback", {}, authHeader);
            assert.strictEqual(rRollback.status, 200);
            assert.strictEqual(rRollback.data.rolledBackCorrectly, true, "Transaction rollback must prevent persistence");

            console.log("   ✅ All ORM Relations (1:1, 1:N, N:1, N:N, 1:1:N, 1:N:N, N:1:N, 3-Table Pivot), Custom SQL & Transaction Rollback verified!");
        }

        console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY!");
    } finally {
        await app.Stop();
        const dbComp = BaseChyz.getComponent("db");
        if (dbComp?.db?.close) {
            await dbComp.db.close();
        }
    }
}

runVerification().catch((err) => {
    console.error("❌ Verification failed:", err);
    process.exit(1);
});
