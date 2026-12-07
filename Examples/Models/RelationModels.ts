/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { DataTypes, Model, ModelManager, Relation } from "../../src/base";

/**
 * 1:N parent for Product (`categories`)
 */
export class CategoryClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "categories";
    }

    public attributes() {
        return {
            name: { type: DataTypes.STRING, allowNull: false },
            slug: { type: DataTypes.STRING, allowNull: false }
        };
    }

    public relations(): Relation[] {
        if (!ModelManager.Product) return [];
        return [
            {
                type: "hasMany",
                model: ModelManager.Product.model(),
                foreignKey: "category_id",
                as: "products"
            }
        ];
    }
}

/**
 * 1:1 detail for Product, and 1:N parent for ProductSpec (`product_details`)
 * Forms 1:1:N chain: Product (1) -> ProductDetail (1) -> ProductSpec (N)
 */
export class ProductDetailClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "product_details";
    }

    public attributes() {
        return {
            product_id: { type: DataTypes.INTEGER, allowNull: false, unique: true },
            manufacturer: { type: DataTypes.STRING, allowNull: false },
            warranty_months: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 24 },
            weight_kg: { type: DataTypes.FLOAT, allowNull: true }
        };
    }

    public relations(): Relation[] {
        const rels: Relation[] = [];
        if (ModelManager.Product) {
            rels.push({
                type: "belongsTo",
                model: ModelManager.Product.model(),
                foreignKey: "product_id",
                as: "product"
            });
        }
        if (ModelManager.ProductSpec) {
            rels.push({
                type: "hasMany",
                model: ModelManager.ProductSpec.model(),
                foreignKey: "product_detail_id",
                as: "specs"
            });
        }
        return rels;
    }
}

/**
 * Child of ProductDetail (`product_specs`) -> completes 1:1:N chain
 */
export class ProductSpecClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "product_specs";
    }

    public attributes() {
        return {
            product_detail_id: { type: DataTypes.INTEGER, allowNull: false },
            spec_key: { type: DataTypes.STRING, allowNull: false },
            spec_value: { type: DataTypes.STRING, allowNull: false }
        };
    }

    public relations(): Relation[] {
        if (!ModelManager.ProductDetail) return [];
        return [
            {
                type: "belongsTo",
                model: ModelManager.ProductDetail.model(),
                foreignKey: "product_detail_id",
                as: "detail"
            }
        ];
    }
}

/**
 * N:N partner for Product (`tags`)
 * Forms 1:N:N chain: Category (1) -> Product (N) -> Tag (N)
 */
export class TagClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "tags";
    }

    public attributes() {
        return {
            name: { type: DataTypes.STRING, allowNull: false }
        };
    }

    public relations(): Relation[] {
        if (!ModelManager.Product || !ModelManager.ProductTag) return [];
        return [
            {
                type: "belongsToMany",
                model: ModelManager.Product.model(),
                through: ModelManager.ProductTag.model(),
                foreignKey: "tag_id",
                otherKey: "product_id",
                as: "products"
            }
        ];
    }
}

/**
 * Classic N:N pivot table (`product_tags`)
 */
export class ProductTagClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "product_tags";
    }

    public attributes() {
        return {
            product_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
            tag_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false }
        };
    }

    public init() {
        super.init();
        this.model().removeAttribute("id");
    }
}

/**
 * Warehouse table (`warehouses`) — 3rd table in the OrderItem 3-table pivot
 */
export class WarehouseClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "warehouses";
    }

    public attributes() {
        return {
            code: { type: DataTypes.STRING, allowNull: false },
            city: { type: DataTypes.STRING, allowNull: false }
        };
    }

    public relations(): Relation[] {
        if (!ModelManager.OrderItem) return [];
        return [
            {
                type: "hasMany",
                model: ModelManager.OrderItem.model(),
                foreignKey: "warehouse_id",
                as: "orderItems"
            }
        ];
    }
}

/**
 * Order table (`orders`)
 */
export class OrderClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "orders";
    }

    public attributes() {
        return {
            order_no: { type: DataTypes.STRING, allowNull: false },
            customer_name: { type: DataTypes.STRING, allowNull: false },
            status: { type: DataTypes.STRING, allowNull: false, defaultValue: "confirmed" }
        };
    }

    public relations(): Relation[] {
        const rels: Relation[] = [];
        if (ModelManager.OrderItem) {
            rels.push({
                type: "hasMany",
                model: ModelManager.OrderItem.model(),
                foreignKey: "order_id",
                as: "items"
            });
        }
        if (ModelManager.Product && ModelManager.OrderItem) {
            rels.push({
                type: "belongsToMany",
                model: ModelManager.Product.model(),
                through: ModelManager.OrderItem.model(),
                foreignKey: "order_id",
                otherKey: "product_id",
                as: "products"
            });
        }
        return rels;
    }
}

/**
 * 3-Table Pivot (`order_items`): links Order + Product + Warehouse with extra columns (quantity, unit_price).
 * Enables:
 * - 3-table pivot queries: Order -> OrderItem -> (Product + Warehouse)
 * - N:1:N queries: OrderItem (N) -> Product (1) -> Tag (N)
 */
export class OrderItemClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "order_items";
    }

    public attributes() {
        return {
            id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
            order_id: { type: DataTypes.INTEGER, allowNull: false },
            product_id: { type: DataTypes.INTEGER, allowNull: false },
            warehouse_id: { type: DataTypes.INTEGER, allowNull: false },
            quantity: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 1 },
            unit_price: { type: DataTypes.FLOAT, allowNull: false, defaultValue: 0 }
        };
    }

    public relations(): Relation[] {
        const rels: Relation[] = [];
        if (ModelManager.Order) {
            rels.push({
                type: "belongsTo",
                model: ModelManager.Order.model(),
                foreignKey: "order_id",
                as: "order"
            });
        }
        if (ModelManager.Product) {
            rels.push({
                type: "belongsTo",
                model: ModelManager.Product.model(),
                foreignKey: "product_id",
                as: "product"
            });
        }
        if (ModelManager.Warehouse) {
            rels.push({
                type: "belongsTo",
                model: ModelManager.Warehouse.model(),
                foreignKey: "warehouse_id",
                as: "warehouse"
            });
        }
        return rels;
    }
}
