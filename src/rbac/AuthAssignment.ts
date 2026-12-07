/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { DataTypes, Model, ModelManager, Relation } from "../base";

export class AuthAssignmentClass extends Model {
    [x: string]: any;

    tableName() {
        return "auth_assignment";
    }

    attributes() {
        return {
            item_name: {
                type: DataTypes.STRING,
                primaryKey: true,
                allowNull: false
            },
            user_id: {
                type: DataTypes.STRING,
                primaryKey: true,
                allowNull: false
            }
        };
    }

    init() {
        super.init();
        this.model().removeAttribute("id");
    }

    relations(): Relation[] {
        if (!ModelManager.AuthItem) return [];
        return [
            {
                type: "hasMany",
                foreignKey: "name",
                sourceKey: "item_name",
                model: ModelManager.AuthItem.model()
            }
        ];
    }
}
