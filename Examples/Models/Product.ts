/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { DataTypes, Model, ModelManager, Relation } from "../../src/base";

export class ProductClass extends Model {
    [x: string]: any;

    public tableName(): string {
        return "products";
    }

    public formName(): string {
        return "Product";
    }

    public attributes() {
        return {
            name: {
                type: DataTypes.STRING,
                allowNull: false,
                validate: {
                    notEmpty: true,
                    len: [2, 200]
                }
            },
            sku: {
                type: DataTypes.STRING,
                allowNull: false
            },
            category: {
                type: DataTypes.STRING,
                allowNull: true,
                defaultValue: "general"
            },
            category_id: {
                type: DataTypes.INTEGER,
                allowNull: true
            },
            price: {
                type: DataTypes.FLOAT,
                allowNull: false,
                defaultValue: 0
            },
            stock: {
                type: DataTypes.INTEGER,
                allowNull: false,
                defaultValue: 0
            },
            created_by: {
                type: DataTypes.INTEGER,
                allowNull: true
            }
        };
    }

    public relations(): Relation[] {
        const rels: Relation[] = [];

        // N:1 -> Product belongsTo Category
        if (ModelManager.Category) {
            rels.push({
                type: "belongsTo",
                model: ModelManager.Category.model(),
                foreignKey: "category_id",
                as: "categoryInfo"
            });
        }

        // 1:1 -> Product hasOne ProductDetail
        if (ModelManager.ProductDetail) {
            rels.push({
                type: "hasOne",
                model: ModelManager.ProductDetail.model(),
                foreignKey: "product_id",
                as: "detail"
            });
        }

        // N:N -> Product belongsToMany Tag via ProductTag
        if (ModelManager.Tag && ModelManager.ProductTag) {
            rels.push({
                type: "belongsToMany",
                model: ModelManager.Tag.model(),
                through: ModelManager.ProductTag.model(),
                foreignKey: "product_id",
                otherKey: "tag_id",
                as: "tags"
            });
        }

        // 1:N -> Product hasMany OrderItem (3-table pivot)
        if (ModelManager.OrderItem) {
            rels.push({
                type: "hasMany",
                model: ModelManager.OrderItem.model(),
                foreignKey: "product_id",
                as: "orderItems"
            });
        }

        // N:N -> Product belongsToMany Order via OrderItem
        if (ModelManager.Order && ModelManager.OrderItem) {
            rels.push({
                type: "belongsToMany",
                model: ModelManager.Order.model(),
                through: ModelManager.OrderItem.model(),
                foreignKey: "product_id",
                otherKey: "order_id",
                as: "orders"
            });
        }

        return rels;
    }
}
