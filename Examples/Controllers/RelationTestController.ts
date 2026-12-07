/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { QueryTypes } from "sequelize";
import {
    AccessControl,
    BadRequestHttpException,
    BaseChyz,
    controller,
    CWebController,
    get,
    JwtHttpBearerAuth,
    ModelManager,
    post,
    Request,
    Response
} from "../../src";

/**
 * Seeds a rich relational dataset inside a single database transaction:
 * - Categories (2)
 * - Products (3) linked to Categories (1:N / N:1)
 * - ProductDetails (3) linked 1:1 to Products
 * - ProductSpecs (6) linked 1:N to ProductDetails -> 1:1:N
 * - Tags (3) & ProductTags (5) linked N:N to Products -> 1:N:N
 * - Warehouses (2), Orders (2), OrderItems (4) -> 3-Table Pivot (Order + Product + Warehouse) & N:1:N
 */
export async function seedRelationalDataset(): Promise<any> {
    const db = BaseChyz.getComponent("db");
    if (!db) {
        throw new BadRequestHttpException("Database component is not active. Start with USE_DB=true (Docker Compose).");
    }

    const transaction = await db.transaction();
    try {
        // Clear in dependency order
        await ModelManager.OrderItem.delete({ where: {}, transaction });
        await ModelManager.Order.delete({ where: {}, transaction });
        await ModelManager.Warehouse.delete({ where: {}, transaction });
        await ModelManager.ProductTag.delete({ where: {}, transaction });
        await ModelManager.Tag.delete({ where: {}, transaction });
        await ModelManager.ProductSpec.delete({ where: {}, transaction });
        await ModelManager.ProductDetail.delete({ where: {}, transaction });
        await ModelManager.Product.delete({ where: {}, transaction });
        await ModelManager.Category.delete({ where: {}, transaction });

        // 1. Categories
        const categories = await ModelManager.Category.bulkCreate(
            [
                { name: "Hardware", slug: "hardware" },
                { name: "Software", slug: "software" }
            ],
            { transaction, returning: true }
        );
        const catHardware = categories[0];
        const catSoftware = categories[1];

        // 2. Products (N:1 -> Category)
        const products = await ModelManager.Product.bulkCreate(
            [
                { name: "Edge IoT Gateway", sku: "HW-GW-01", category: "hardware", category_id: catHardware.id, price: 250.0, stock: 40, created_by: 1 },
                { name: "Industrial Sensor Pro", sku: "HW-SN-02", category: "hardware", category_id: catHardware.id, price: 85.0, stock: 120, created_by: 1 },
                { name: "Chyz Enterprise Suite", sku: "SW-CH-01", category: "software", category_id: catSoftware.id, price: 500.0, stock: 999, created_by: 1 }
            ],
            { transaction, returning: true }
        );
        const [pGateway, pSensor, pSuite] = products;

        // 3. ProductDetails (1:1 -> Product)
        const details = await ModelManager.ProductDetail.bulkCreate(
            [
                { product_id: pGateway.id, manufacturer: "Chy Hardware Labs", warranty_months: 36, weight_kg: 1.4 },
                { product_id: pSensor.id, manufacturer: "Chy Hardware Labs", warranty_months: 24, weight_kg: 0.25 },
                { product_id: pSuite.id, manufacturer: "Chy Software", warranty_months: 12, weight_kg: 0 }
            ],
            { transaction, returning: true }
        );
        const [dGateway, dSensor, dSuite] = details;

        // 4. ProductSpecs (1:1:N -> Product -> ProductDetail -> ProductSpec[])
        await ModelManager.ProductSpec.bulkCreate(
            [
                { product_detail_id: dGateway.id, spec_key: "CPU", spec_value: "Quad-Core ARM64" },
                { product_detail_id: dGateway.id, spec_key: "Connectivity", spec_value: "Ethernet + LoRaWAN + 5G" },
                { product_detail_id: dSensor.id, spec_key: "Protection", spec_value: "IP67 Waterproof" },
                { product_detail_id: dSensor.id, spec_key: "Battery", spec_value: "5 Years Li-SOCl2" },
                { product_detail_id: dSuite.id, spec_key: "Runtime", spec_value: "Node.js 20+ / TypeScript" },
                { product_detail_id: dSuite.id, spec_key: "Auth", spec_value: "Yii3-Compatible Hierarchical RBAC" }
            ],
            { transaction }
        );

        // 5. Tags & ProductTags (N:N -> Product <-> Tag, forming 1:N:N from Category)
        const tags = await ModelManager.Tag.bulkCreate(
            [
                { name: "iot" },
                { name: "enterprise" },
                { name: "bestseller" }
            ],
            { transaction, returning: true }
        );
        const [tIot, tEnterprise, tBestseller] = tags;

        await ModelManager.ProductTag.bulkCreate(
            [
                { product_id: pGateway.id, tag_id: tIot.id },
                { product_id: pGateway.id, tag_id: tEnterprise.id },
                { product_id: pSensor.id, tag_id: tIot.id },
                { product_id: pSensor.id, tag_id: tBestseller.id },
                { product_id: pSuite.id, tag_id: tEnterprise.id },
                { product_id: pSuite.id, tag_id: tBestseller.id }
            ],
            { transaction }
        );

        // 6. Warehouses, Orders, OrderItems (3-Table Pivot: Order + Product + Warehouse)
        const warehouses = await ModelManager.Warehouse.bulkCreate(
            [
                { code: "IST-01", city: "Istanbul" },
                { code: "ANK-02", city: "Ankara" }
            ],
            { transaction, returning: true }
        );
        const [wIst, wAnk] = warehouses;

        const orders = await ModelManager.Order.bulkCreate(
            [
                { order_no: "ORD-2026-001", customer_name: "Anadolu Enerji A.S.", status: "confirmed" },
                { order_no: "ORD-2026-002", customer_name: "Marmara Lojistik Ltd.", status: "shipped" }
            ],
            { transaction, returning: true }
        );
        const [o1, o2] = orders;

        await ModelManager.OrderItem.bulkCreate(
            [
                { order_id: o1.id, product_id: pGateway.id, warehouse_id: wIst.id, quantity: 4, unit_price: 250.0 },
                { order_id: o1.id, product_id: pSensor.id, warehouse_id: wAnk.id, quantity: 20, unit_price: 85.0 },
                { order_id: o2.id, product_id: pSuite.id, warehouse_id: wIst.id, quantity: 2, unit_price: 500.0 },
                { order_id: o2.id, product_id: pGateway.id, warehouse_id: wAnk.id, quantity: 3, unit_price: 240.0 }
            ],
            { transaction }
        );

        await transaction.commit();

        return {
            categories: categories.length,
            products: products.length,
            details: details.length,
            tags: tags.length,
            warehouses: warehouses.length,
            orders: orders.length
        };
    } catch (err) {
        await transaction.rollback();
        throw err;
    }
}

@controller("/api/relations")
export class RelationTestController extends CWebController {

    private ensureDb(): void {
        if (!BaseChyz.getComponent("db") || !ModelManager.Category) {
            throw new BadRequestHttpException(
                "PostgreSQL DB mode is required for relation & custom SQL tests. Start with USE_DB=true (e.g. docker compose up)."
            );
        }
    }

    public behaviors(): any[] {
        return [
            {
                authenticator: {
                    class: JwtHttpBearerAuth
                },
                access: {
                    class: AccessControl,
                    rules: [
                        {
                            allow: true,
                            actions: [
                                "oneToOne",
                                "oneToMany",
                                "manyToOne",
                                "manyToMany",
                                "oneToOneToMany",
                                "oneToManyToMany",
                                "manyToOneToMany",
                                "threeTablePivot",
                                "customQuery"
                            ],
                            permissions: ["viewProducts"],
                            verbs: ["GET"]
                        },
                        {
                            allow: true,
                            actions: ["seed", "transactionRollback"],
                            permissions: ["manageProducts"],
                            verbs: ["POST"]
                        }
                    ]
                }
            }
        ];
    }

    /**
     * Re-seeds all relational tables inside a DB transaction.
     */
    @post("/seed")
    public async seed(_req: Request, _res: Response) {
        this.ensureDb();
        const summary = await seedRelationalDataset();
        return {
            success: true,
            message: "Relational dataset seeded successfully inside a transaction.",
            summary
        };
    }

    /**
     * 1:1 Relation -> Product <-> ProductDetail
     */
    @get("/one-to-one")
    public async oneToOne(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Product.findAll({
            include: [{ model: ModelManager.ProductDetail.model(), as: "detail" }],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "1:1 (Product -> ProductDetail)", count: data.length, data };
    }

    /**
     * 1:N Relation -> Category -> Product[]
     */
    @get("/one-to-many")
    public async oneToMany(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Category.findAll({
            include: [{ model: ModelManager.Product.model(), as: "products" }],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "1:N (Category -> Product[])", count: data.length, data };
    }

    /**
     * N:1 Relation -> Product -> Category
     */
    @get("/many-to-one")
    public async manyToOne(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Product.findAll({
            include: [{ model: ModelManager.Category.model(), as: "categoryInfo" }],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "N:1 (Product -> Category)", count: data.length, data };
    }

    /**
     * N:N Relation -> Product <-> Tag via ProductTag pivot
     */
    @get("/many-to-many")
    public async manyToMany(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Product.findAll({
            include: [
                {
                    model: ModelManager.Tag.model(),
                    as: "tags",
                    through: { attributes: [] }
                }
            ],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "N:N (Product <-> Tag via ProductTag)", count: data.length, data };
    }

    /**
     * 1:1:N Relation -> Product (1) -> ProductDetail (1) -> ProductSpec (N)
     */
    @get("/one-to-one-to-many")
    public async oneToOneToMany(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Product.findAll({
            include: [
                {
                    model: ModelManager.ProductDetail.model(),
                    as: "detail",
                    include: [{ model: ModelManager.ProductSpec.model(), as: "specs" }]
                }
            ],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "1:1:N (Product -> ProductDetail -> ProductSpec[])", count: data.length, data };
    }

    /**
     * 1:N:N Relation -> Category (1) -> Product (N) -> Tag (N)
     */
    @get("/one-to-many-to-many")
    public async oneToManyToMany(_req: Request, _res: Response) {
        this.ensureDb();
        const data = await ModelManager.Category.findAll({
            include: [
                {
                    model: ModelManager.Product.model(),
                    as: "products",
                    include: [
                        {
                            model: ModelManager.Tag.model(),
                            as: "tags",
                            through: { attributes: [] }
                        }
                    ]
                }
            ],
            order: [["id", "ASC"]]
        });
        return { success: true, relation: "1:N:N (Category -> Product[] -> Tag[])", count: data.length, data };
    }

    /**
     * N:1:N Relation -> OrderItem (N) -> Product (1) -> Tag (N)
     * Also includes Product -> Category (N:1) -> sibling Products (1:N)
     */
    @get("/many-to-one-to-many")
    public async manyToOneToMany(_req: Request, _res: Response) {
        this.ensureDb();
        const orderItemToProductTags = await ModelManager.OrderItem.findAll({
            include: [
                {
                    model: ModelManager.Product.model(),
                    as: "product",
                    include: [
                        {
                            model: ModelManager.Tag.model(),
                            as: "tags",
                            through: { attributes: [] }
                        }
                    ]
                }
            ],
            order: [["id", "ASC"]]
        });

        const productToCategorySiblings = await ModelManager.Product.findAll({
            include: [
                {
                    model: ModelManager.Category.model(),
                    as: "categoryInfo",
                    include: [{ model: ModelManager.Product.model(), as: "products" }]
                }
            ],
            order: [["id", "ASC"]]
        });

        return {
            success: true,
            relation: "N:1:N (OrderItem -> Product -> Tag[] & Product -> Category -> Product[])",
            orderItemToProductTags,
            productToCategorySiblings
        };
    }

    /**
     * 3-Table Pivot Relation -> Order + Product + Warehouse via OrderItem
     */
    @get("/three-table-pivot")
    public async threeTablePivot(_req: Request, _res: Response) {
        this.ensureDb();
        const ordersWithPivot = await ModelManager.Order.findAll({
            include: [
                {
                    model: ModelManager.OrderItem.model(),
                    as: "items",
                    include: [
                        {
                            model: ModelManager.Product.model(),
                            as: "product",
                            include: [{ model: ModelManager.Category.model(), as: "categoryInfo" }]
                        },
                        {
                            model: ModelManager.Warehouse.model(),
                            as: "warehouse"
                        }
                    ]
                }
            ],
            order: [["id", "ASC"]]
        });

        const warehousesWithPivot = await ModelManager.Warehouse.findAll({
            include: [
                {
                    model: ModelManager.OrderItem.model(),
                    as: "orderItems",
                    include: [
                        { model: ModelManager.Order.model(), as: "order" },
                        { model: ModelManager.Product.model(), as: "product" }
                    ]
                }
            ],
            order: [["id", "ASC"]]
        });

        return {
            success: true,
            relation: "3-Table Pivot (Order + Product + Warehouse via OrderItem)",
            ordersWithPivot,
            warehousesWithPivot
        };
    }

    /**
     * Custom Raw SQL Query using `Model.rawQuery()` with parameterized replacements:
     * Joins 5 tables (orders, order_items, products, categories, warehouses) + GROUP BY + SUM/COUNT.
     */
    @get("/custom-query")
    public async customQuery(req: Request, _res: Response) {
        this.ensureDb();
        const minTotal = Number(req.query.minTotal || 0);
        const city = req.query.city ? String(req.query.city) : null;

        const cityFilter = city ? "AND w.city = :city" : "";

        const sql = `
            SELECT
                o.order_no,
                o.customer_name,
                w.code AS warehouse_code,
                w.city AS warehouse_city,
                c.name AS category_name,
                COUNT(oi.id)::int AS line_count,
                SUM(oi.quantity)::int AS total_units,
                SUM(oi.quantity * oi.unit_price)::float AS line_total
            FROM order_items oi
            INNER JOIN orders o ON o.id = oi.order_id
            INNER JOIN products p ON p.id = oi.product_id
            INNER JOIN warehouses w ON w.id = oi.warehouse_id
            LEFT JOIN categories c ON c.id = p.category_id
            WHERE 1 = 1 ${cityFilter}
            GROUP BY o.order_no, o.customer_name, w.code, w.city, c.name
            HAVING SUM(oi.quantity * oi.unit_price) >= :minTotal
            ORDER BY line_total DESC
        `;

        const rows = await ModelManager.OrderItem.rawQuery(sql, {
            replacements: { minTotal, ...(city ? { city } : {}) },
            type: QueryTypes.SELECT
        });

        return {
            success: true,
            queryType: "Custom Raw SQL (5-Table JOIN + GROUP BY + HAVING + Parameterized Replacements)",
            filters: { minTotal, city },
            count: rows.length,
            rows
        };
    }

    /**
     * Transaction Rollback Test: inserts a temporary category inside a transaction,
     * throws an intentional error, rolls back, and proves the record was NOT persisted.
     */
    @post("/transaction-rollback")
    public async transactionRollback(_req: Request, _res: Response) {
        this.ensureDb();
        const db = BaseChyz.getComponent("db");
        const tempSlug = `rollback-test-${Date.now()}`;
        const transaction = await db.transaction();

        try {
            await ModelManager.Category.save(
                { name: "Temporary Rollback Category", slug: tempSlug },
                { transaction }
            );
            throw new Error("Intentional failure to verify transaction rollback");
        } catch (_err) {
            await transaction.rollback();
        }

        const shouldBeNull = await ModelManager.Category.findOne({ where: { slug: tempSlug } });
        return {
            success: true,
            rolledBackCorrectly: shouldBeNull === null,
            tempSlug
        };
    }
}

export default RelationTestController;
