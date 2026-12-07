/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

export interface RbacItem {
    type: number;
    name: string;
    description?: string | null;
    ruleName?: string | null;
    rule_name?: string | null;
    data?: any;
    params?: any;
    createdAt?: number | Date;
    updatedAt?: number | Date;
}

export interface Role extends RbacItem {
    type: 1 | number;
}

export interface Permission extends RbacItem {
    type: 2 | number;
}

export interface Assignment {
    userId: string;
    itemName: string;
    user_id?: string;
    item_name?: string;
    createdAt?: number | Date;
}

/**
 * RuleInterface represents a business constraint that may be associated with a role or permission
 * (equivalent to Yii2 `yii\rbac\Rule` and Yii3 `Yiisoft\Rbac\RuleInterface`).
 */
export interface RuleInterface {
    /**
     * Unique name of the rule (e.g. 'isAuthor').
     */
    name: string;

    /**
     * Executes the rule.
     * @param userId the user ID.
     * @param item the role or permission that this rule is associated with.
     * @param params parameters passed to `WebUser.can()` / `AuthManager.checkAccess()`.
     * @returns boolean indicating whether the rule permits access.
     */
    execute(
        userId: string | number,
        item: RbacItem,
        params?: Record<string, any> | any
    ): Promise<boolean> | boolean;
}

/**
 * Convenience base class for custom RBAC rules.
 */
export abstract class BaseRule implements RuleInterface {
    public abstract name: string;

    public abstract execute(
        userId: string | number,
        item: RbacItem,
        params?: Record<string, any> | any
    ): Promise<boolean> | boolean;
}
