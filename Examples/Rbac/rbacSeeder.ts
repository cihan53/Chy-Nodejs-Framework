/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { AuthManager } from "../../src/rbac";
import { AuthorRule } from "./AuthorRule";

/**
 * Configures the canonical Yii Guide RBAC hierarchy:
 * - Rules:
 *   - isAuthor (AuthorRule)
 * - Permissions:
 *   - viewPost
 *   - createPost
 *   - updatePost
 *   - updateOwnPost (uses AuthorRule, child: updatePost)
 *   - deletePost
 *   - manageRbac
 * - Roles:
 *   - reader -> [viewPost]
 *   - author -> [reader, createPost, updateOwnPost]
 *   - admin  -> [author, updatePost, deletePost, manageRbac]
 * - Assignments:
 *   - User 1 (admin)  -> 'admin'
 *   - User 2 (ali)    -> 'author'
 *   - User 3 (veli)   -> 'author'
 *   - User 4 (reader) -> 'reader'
 */
export async function seedRbacHierarchy(auth: AuthManager): Promise<void> {
    await auth.removeAll();

    // 1. Register AuthorRule
    const authorRule = new AuthorRule();
    await auth.addRule(authorRule);

    // 2. Create Permissions
    const viewPost = await auth.addPermission("viewPost", "View blog posts");
    const createPost = await auth.addPermission("createPost", "Create a new post");
    const updatePost = await auth.addPermission("updatePost", "Update any post");
    const updateOwnPost = await auth.addPermission(
        "updateOwnPost",
        "Update only own post",
        authorRule.name
    );
    const deletePost = await auth.addPermission("deletePost", "Delete any post");
    const manageRbac = await auth.addPermission("manageRbac", "Assign or revoke RBAC roles");
    const viewProducts = await auth.addPermission("viewProducts", "List and view products");
    const manageProducts = await auth.addPermission("manageProducts", "Create, bulk insert, update, and delete products");

    // Link updateOwnPost -> updatePost so checking user.can('updatePost', { post })
    // traverses up to updateOwnPost and executes AuthorRule!
    await auth.addChild(updateOwnPost, updatePost);

    // 3. Create Roles & Hierarchy
    const reader = await auth.addRole("reader", "Read-only user");
    await auth.addChild(reader, viewPost);
    await auth.addChild(reader, viewProducts);

    const author = await auth.addRole("author", "Content author");
    await auth.addChild(author, reader);
    await auth.addChild(author, createPost);
    await auth.addChild(author, updateOwnPost);

    const admin = await auth.addRole("admin", "System administrator");
    await auth.addChild(admin, author);
    await auth.addChild(admin, updatePost);
    await auth.addChild(admin, deletePost);
    await auth.addChild(admin, manageRbac);
    await auth.addChild(admin, manageProducts);

    // 4. Assign Roles to Demo Users
    await auth.assign(admin, 1);   // admin
    await auth.assign(author, 2);  // ali
    await auth.assign(author, 3);  // veli
    await auth.assign(reader, 4);  // reader
}
