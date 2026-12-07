/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { BaseRule, RbacItem } from "../../src/rbac";

/**
 * Yii Guide AuthorRule equivalent (`Yiisoft\Rbac\RuleInterface` / `yii\rbac\Rule`).
 * Checks if the authenticated user ID matches the authorId of the post passed in `params`.
 */
export class AuthorRule extends BaseRule {
    public name = "isAuthor";

    public execute(
        userId: string | number,
        _item: RbacItem,
        params: Record<string, any> = {}
    ): boolean {
        if (!params) return false;
        const postAuthorId = params.post?.authorId ?? params.authorId;
        if (postAuthorId === undefined || postAuthorId === null) {
            return false;
        }
        return String(postAuthorId) === String(userId);
    }
}
