/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import {
    AccessControl,
    BadRequestHttpException,
    BaseChyz,
    controller,
    CWebController,
    del,
    get,
    JwtHttpBearerAuth,
    ModelManager,
    NotFoundHttpException,
    post,
    put,
    Request,
    Response,
    ValidationHttpException
} from "../../src";

interface InMemoryProduct {
    id: number;
    name: string;
    sku: string;
    category: string;
    price: number;
    stock: number;
    created_by: number | null;
}

/**
 * Fallback in-memory repository used only when USE_DB is not enabled.
 * When PostgreSQL is active (e.g. via Docker Compose), real Sequelize ModelManager.Product is used.
 */
class InMemoryProductFallback {
    private items: InMemoryProduct[] = [
        { id: 1, name: "Chyz Enterprise License", sku: "CHYZ-ENT-01", category: "software", price: 499.9, stock: 100, created_by: 1 },
        { id: 2, name: "Yii RBAC Migration Pack", sku: "CHYZ-RBAC-02", category: "plugin", price: 149.5, stock: 50, created_by: 1 }
    ];
    private nextId = 3;

    public findAndCountAll(opts: { category?: string; limit: number; offset: number }) {
        let list = [...this.items];
        if (opts.category) {
            list = list.filter((p) => p.category === opts.category);
        }
        const count = list.length;
        const rows = list.slice(opts.offset, opts.offset + opts.limit);
        return { count, rows };
    }

    public findOne(id: number) {
        return this.items.find((p) => p.id === id) ?? null;
    }

    public stats() {
        const count = this.items.length;
        const totalStock = this.items.reduce((acc, p) => acc + p.stock, 0);
        const prices = this.items.map((p) => p.price);
        return {
            count,
            hasItems: count > 0,
            totalStock,
            minPrice: prices.length ? Math.min(...prices) : 0,
            maxPrice: prices.length ? Math.max(...prices) : 0
        };
    }

    public save(data: Partial<InMemoryProduct>) {
        const item: InMemoryProduct = {
            id: this.nextId++,
            name: String(data.name || ""),
            sku: String(data.sku || ""),
            category: String(data.category || "general"),
            price: Number(data.price ?? 0),
            stock: Number(data.stock ?? 0),
            created_by: data.created_by ?? null
        };
        this.items.push(item);
        return item;
    }

    public bulkCreate(records: Partial<InMemoryProduct>[]) {
        return records.map((r) => this.save(r));
    }

    public update(id: number, data: Partial<InMemoryProduct>) {
        const item = this.findOne(id);
        if (!item) return 0;
        if (data.name !== undefined) item.name = data.name;
        if (data.sku !== undefined) item.sku = data.sku;
        if (data.category !== undefined) item.category = data.category;
        if (data.price !== undefined) item.price = Number(data.price);
        if (data.stock !== undefined) item.stock = Number(data.stock);
        return 1;
    }

    public deleteById(id: number) {
        const before = this.items.length;
        this.items = this.items.filter((p) => p.id !== id);
        return before - this.items.length;
    }

    public deleteByIds(ids: number[]) {
        const idSet = new Set(ids.map(Number));
        const before = this.items.length;
        this.items = this.items.filter((p) => !idSet.has(p.id));
        return before - this.items.length;
    }
}

const memoryFallback = new InMemoryProductFallback();

@controller("/api/products")
export class ProductController extends CWebController {

    private isDbActive(): boolean {
        return Boolean(BaseChyz.getComponent("db") && ModelManager.Product);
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
                            actions: ["list", "stats", "view"],
                            permissions: ["viewProducts"],
                            verbs: ["GET"]
                        },
                        {
                            allow: true,
                            actions: ["create", "bulkInsert", "update", "remove", "bulkDelete"],
                            permissions: ["manageProducts"]
                        }
                    ]
                }
            }
        ];
    }

    /**
     * SELECT with pagination & optional category filter (`findAndCountAll`)
     */
    @get("/")
    public async list(req: Request, _res: Response) {
        const limit = Math.min(Number(req.query.limit || 20), 100);
        const offset = Math.max(Number(req.query.offset || 0), 0);
        const category = req.query.category ? String(req.query.category) : undefined;

        if (this.isDbActive()) {
            const where: Record<string, any> = {};
            if (category) where.category = category;
            const result = await ModelManager.Product.findAndCountAll({
                where,
                limit,
                offset,
                order: [["id", "ASC"]]
            });
            return {
                success: true,
                storage: "postgres",
                count: result.count,
                rows: result.rows
            };
        }

        const result = memoryFallback.findAndCountAll({ category, limit, offset });
        return {
            success: true,
            storage: "memory",
            count: result.count,
            rows: result.rows
        };
    }

    /**
     * AGGREGATE STATS using `Model.count()`, `Model.exists()`, `Model.sum()`, `Model.min()`, `Model.max()`
     * Defined before `/:id` so `/stats` is matched directly.
     */
    @get("/stats")
    public async stats(_req: Request, _res: Response) {
        if (this.isDbActive()) {
            const [count, hasItems, totalStock, minPrice, maxPrice] = await Promise.all([
                ModelManager.Product.count(),
                ModelManager.Product.exists(),
                ModelManager.Product.sum("stock"),
                ModelManager.Product.min("price"),
                ModelManager.Product.max("price")
            ]);
            return {
                success: true,
                storage: "postgres",
                stats: {
                    count: Number(count || 0),
                    hasItems: Boolean(hasItems),
                    totalStock: Number(totalStock || 0),
                    minPrice: Number(minPrice || 0),
                    maxPrice: Number(maxPrice || 0)
                }
            };
        }

        return {
            success: true,
            storage: "memory",
            stats: memoryFallback.stats()
        };
    }

    /**
     * SELECT single record (`findByPk`)
     */
    @get("/:id")
    public async view(req: Request, _res: Response) {
        const id = Number(req.params.id);
        const item = this.isDbActive()
            ? await ModelManager.Product.findByPk(id)
            : memoryFallback.findOne(id);

        if (!item) {
            throw new NotFoundHttpException(`Product #${id} not found.`);
        }
        return {
            success: true,
            storage: this.isDbActive() ? "postgres" : "memory",
            data: item
        };
    }

    /**
     * Single INSERT using Yii-style `model.load(req.body, 'Product')` + `model.save()`
     */
    @post("/")
    public async create(req: Request, res: Response) {
        const payload = req.body?.Product ? req.body : { Product: req.body };
        const p = payload.Product;
        if (!p || !p.name || !p.sku) {
            throw new BadRequestHttpException("Fields 'name' and 'sku' are required.");
        }

        const userId = (req as any).identity?.getId?.() ?? null;

        if (this.isDbActive()) {
            const productModel = ModelManager.Product;
            productModel.load(payload, "Product");
            const saved = await productModel.save({ created_by: userId });
            if (!saved) {
                throw new ValidationHttpException(productModel.errors);
            }
            return res.status(201).json({
                success: true,
                storage: "postgres",
                data: saved
            });
        }

        const saved = memoryFallback.save({ ...p, created_by: userId });
        return res.status(201).json({
            success: true,
            storage: "memory",
            data: saved
        });
    }

    /**
     * BULK INSERT using `Model.bulkCreate()`
     */
    @post("/bulk")
    public async bulkInsert(req: Request, res: Response) {
        const items = req.body?.items;
        if (!Array.isArray(items) || items.length === 0) {
            throw new BadRequestHttpException("Body must contain a non-empty 'items' array.");
        }

        const userId = (req as any).identity?.getId?.() ?? null;
        const prepared = items.map((item: any) => ({
            name: item.name,
            sku: item.sku,
            category: item.category || "general",
            price: Number(item.price ?? 0),
            stock: Number(item.stock ?? 0),
            created_by: userId
        }));

        if (this.isDbActive()) {
            const productModel = ModelManager.Product;
            productModel.bulkLoad({ items: prepared }, "items");
            const created = await productModel.bulkCreate(undefined, { validate: true });
            if (!created) {
                throw new ValidationHttpException(productModel.errors);
            }
            return res.status(201).json({
                success: true,
                storage: "postgres",
                insertedCount: created.length,
                data: created
            });
        }

        const created = memoryFallback.bulkCreate(prepared);
        return res.status(201).json({
            success: true,
            storage: "memory",
            insertedCount: created.length,
            data: created
        });
    }

    /**
     * UPDATE single record (`Model.update()`)
     */
    @put("/:id")
    public async update(req: Request, _res: Response) {
        const id = Number(req.params.id);
        const body = req.body?.Product || req.body || {};

        if (this.isDbActive()) {
            const existing = await ModelManager.Product.findOne({ where: { id } });
            if (!existing) {
                throw new NotFoundHttpException(`Product #${id} not found.`);
            }
            const updateData: Record<string, any> = {};
            for (const key of ["name", "sku", "category", "price", "stock"]) {
                if (body[key] !== undefined) updateData[key] = body[key];
            }
            const [affectedCount] = await ModelManager.Product.update(updateData, { where: { id } });
            const updated = await ModelManager.Product.findOne({ where: { id } });
            return {
                success: true,
                storage: "postgres",
                affectedCount,
                data: updated
            };
        }

        const affectedCount = memoryFallback.update(id, body);
        if (!affectedCount) {
            throw new NotFoundHttpException(`Product #${id} not found.`);
        }
        return {
            success: true,
            storage: "memory",
            affectedCount,
            data: memoryFallback.findOne(id)
        };
    }

    /**
     * BULK DELETE (`Model.delete({ where: { id: ids } })`)
     * Registered before /:id so Express matches /bulk accurately.
     */
    @del("/bulk")
    public async bulkDelete(req: Request, _res: Response) {
        const ids = req.body?.ids;
        if (!Array.isArray(ids) || ids.length === 0) {
            throw new BadRequestHttpException("Body must contain a non-empty 'ids' array.");
        }

        if (this.isDbActive()) {
            const deletedCount = await ModelManager.Product.delete({ where: { id: ids } });
            return {
                success: true,
                storage: "postgres",
                deletedCount
            };
        }

        const deletedCount = memoryFallback.deleteByIds(ids);
        return {
            success: true,
            storage: "memory",
            deletedCount
        };
    }

    /**
     * Single DELETE (`Model.delete({ where: { id } })`)
     */
    @del("/:id")
    public async remove(req: Request, _res: Response) {
        const id = Number(req.params.id);

        if (this.isDbActive()) {
            const deletedCount = await ModelManager.Product.delete({ where: { id } });
            if (!deletedCount) {
                throw new NotFoundHttpException(`Product #${id} not found.`);
            }
            return {
                success: true,
                storage: "postgres",
                deletedCount,
                message: `Product #${id} deleted.`
            };
        }

        const deletedCount = memoryFallback.deleteById(id);
        if (!deletedCount) {
            throw new NotFoundHttpException(`Product #${id} not found.`);
        }
        return {
            success: true,
            storage: "memory",
            deletedCount,
            message: `Product #${id} deleted.`
        };
    }
}

export default ProductController;
