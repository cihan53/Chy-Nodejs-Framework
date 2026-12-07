/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { DataTypes, Model, ModelManager, Relation } from "../base";

export class AuthItemClass extends Model {
    [x: string]: any;

    tableName() {
        return "auth_item";
    }

    attributes() {
        return {
            name: {
                type: DataTypes.STRING,
                primaryKey: true,
                allowNull: false
            },
            type: {
                type: DataTypes.INTEGER,
                allowNull: false
            },
            description: {
                type: DataTypes.STRING,
                allowNull: true
            },
            rule_name: {
                type: DataTypes.STRING,
                allowNull: true
            }
        };
    }

    init() {
        super.init();
        this.model().removeAttribute("id");
    }

    relations(): Relation[] {
        if (!ModelManager.AuthAssignment) return [];
        return [
            {
                type: "hasOne",
                foreignKey: "item_name",
                model: ModelManager.AuthAssignment.model()
            }
        ];
    }
}
