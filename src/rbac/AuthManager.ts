/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { Component, InvalidConfigException, ModelManager } from "../base";
import { BaseChyz, InvalidArgumentException } from "../index";
import { Utils } from "../requiments/Utils";
import { Assignment, Permission, RbacItem, Role, RuleInterface } from "./Rule";
import { AuthItemClass } from "./AuthItem";
import { AuthItemChildClass } from "./AuthItemChild";
import { AuthAssignmentClass } from "./AuthAssignment";

export class AuthManager extends Component {
    static readonly TYPE_ROLE = 1;
    static readonly TYPE_PERMISSION = 2;

    /**
     * Storage backend mode:
     * - 'auto' (default): uses Sequelize DB models if 'db' component is configured, otherwise in-memory storage.
     * - 'db': forces Sequelize DB models (AuthItem, AuthItemChild, AuthAssignment).
     * - 'memory': uses in-memory storage (Yii3 InMemoryStorage style, ideal for microservices/testing/JSON seeding).
     */
    public storage: "auto" | "db" | "memory" = "auto";

    /**
     * In-memory storage structures (also used for rule instances).
     */
    protected items: Record<string, RbacItem> = {};
    protected parents: Record<string, string[]> = {}; // parentName => childNames[]
    protected userAssignments: Record<string, Record<string, Assignment>> = {}; // userId => { itemName => Assignment }
    protected rules: Record<string, RuleInterface> = {};

    /**
     * Cached assignments per userId. Automatically invalidated on assign/revoke/removeAll.
     */
    public checkAccessAssignments: Record<string, Record<string, any>> = {};

    /**
     * Default roles that are assigned to all users implicitly.
     */
    public defaultRoles: string[] = [];

    public init() {
        BaseChyz.info("Auth Manager init....");

        // Auto-register RBAC Sequelize models if a DB component exists and they aren't registered yet
        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
        }
    }

    protected isDbMode(): boolean {
        if (this.storage === "memory") return false;
        if (this.storage === "db") return true;
        return Boolean(BaseChyz.getComponent("db"));
    }

    protected ensureRbacModelsRegistered(): void {
        if (!BaseChyz.getComponent("db")) return;
        let registeredNew = false;

        if (!ModelManager.AuthItem) {
            ModelManager.AuthItem = new AuthItemClass();
            registeredNew = true;
        }
        if (!ModelManager.AuthItemChild) {
            ModelManager.AuthItemChild = new AuthItemChildClass();
            registeredNew = true;
        }
        if (!ModelManager.AuthAssignment) {
            ModelManager.AuthAssignment = new AuthAssignmentClass();
            registeredNew = true;
        }

        if (registeredNew) {
            ModelManager.AuthItem.init();
            ModelManager.AuthItemChild.init();
            ModelManager.AuthAssignment.init();
        }
    }

    /**
     * Invalidates cached assignments for a specific user or all users.
     */
    public invalidateCache(userId?: string | number): void {
        if (userId !== undefined && userId !== null) {
            delete this.checkAccessAssignments[userId.toString()];
        } else {
            this.checkAccessAssignments = {};
        }
    }

    // =========================================================================
    // 1. Access Checking & Rule Execution
    // =========================================================================

    /**
     * Checks if the user has the specified permission or role.
     */
    public async checkAccess(
        userId: string | number | null | undefined,
        permissionName: string,
        params: Record<string, any> | any = {}
    ): Promise<boolean> {
        if (userId === null || userId === undefined || this.isEmptyUserId(userId.toString())) {
            return false;
        }

        const uid = userId.toString();
        let assignments: Record<string, any>;

        if (!this.checkAccessAssignments[uid]) {
            assignments = await this.getAssignments(userId);
            this.checkAccessAssignments[uid] = assignments;
        } else {
            assignments = this.checkAccessAssignments[uid];
        }

        if (this.hasNoAssignments(assignments)) {
            return false;
        }

        return await this.checkAccessRecursive(userId, permissionName, params, assignments);
    }

    public async checkAccessFromCache(
        userId: string | number,
        permissionName: string,
        params: Record<string, any> | any = {}
    ): Promise<boolean> {
        return this.checkAccess(userId, permissionName, params);
    }

    public async checkAccessRecursive(
        user: string | number,
        itemName: string,
        params: Record<string, any> | any,
        assignments: Record<string, any>
    ): Promise<boolean> {
        const item: any = await this.getItem(itemName);
        if (!item) {
            return false;
        }

        // Execute associated Rule (if any)
        if (!(await this.executeRule(user, item, params))) {
            return false;
        }

        if (assignments[itemName] || this.isDefaultRole(itemName)) {
            return true;
        }

        // Traverse parent items in the hierarchy that have `itemName` as child
        const parentNames = await this.getParentNames(itemName);
        for (const parentName of parentNames) {
            if (await this.checkAccessRecursive(user, parentName, params, assignments)) {
                return true;
            }
        }

        return false;
    }

    protected isDefaultRole(itemName: string): boolean {
        if (Array.isArray(this.defaultRoles)) {
            return this.defaultRoles.includes(itemName);
        }
        return Boolean(Utils.find(this.defaultRoles, (r: string) => r === itemName));
    }

    /**
     * Executes the rule associated with the given RBAC item.
     * If the item does not specify a rule, returns true.
     */
    protected async executeRule(
        user: string | number,
        item: RbacItem | any,
        params: Record<string, any> | any
    ): Promise<boolean> {
        const ruleName = item.ruleName ?? item.rule_name ?? item.dataValues?.rule_name;
        if (!ruleName) {
            return true;
        }

        const rule = await this.getRule(ruleName);
        if (!rule || typeof rule.execute !== "function") {
            throw new InvalidConfigException(`Rule not found: "${ruleName}"`);
        }

        return Boolean(await rule.execute(user, item, params));
    }

    // =========================================================================
    // 2. Factory & CRUD Methods (Roles, Permissions, Rules)
    // =========================================================================

    public createRole(name: string, description: string | null = null, ruleName: string | null = null, data: any = null): Role {
        return {
            type: AuthManager.TYPE_ROLE,
            name,
            description,
            ruleName,
            rule_name: ruleName,
            data
        };
    }

    public createPermission(name: string, description: string | null = null, ruleName: string | null = null, data: any = null): Permission {
        return {
            type: AuthManager.TYPE_PERMISSION,
            name,
            description,
            ruleName,
            rule_name: ruleName,
            data
        };
    }

    /**
     * Adds a role, permission, or rule to the RBAC system.
     */
    public async add(object: Role | Permission | RuleInterface): Promise<boolean> {
        if (this.isRuleObject(object)) {
            return this.addRule(object);
        }
        return this.addItem(object as RbacItem);
    }

    public async addRole(role: Role | string, description: string | null = null, ruleName: string | null = null): Promise<Role> {
        const item = typeof role === "string" ? this.createRole(role, description, ruleName) : { ...role, type: AuthManager.TYPE_ROLE };
        await this.addItem(item);
        return item;
    }

    public async addPermission(permission: Permission | string, description: string | null = null, ruleName: string | null = null): Promise<Permission> {
        const item = typeof permission === "string"
            ? this.createPermission(permission, description, ruleName)
            : { ...permission, type: AuthManager.TYPE_PERMISSION };
        await this.addItem(item);
        return item;
    }

    protected async addItem(item: RbacItem): Promise<boolean> {
        if (!item.name) {
            throw new InvalidArgumentException("RBAC item name cannot be empty.");
        }
        const ruleName = item.ruleName ?? item.rule_name ?? null;

        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            const existing = await ModelManager.AuthItem.findOne({ where: { name: item.name } });
            if (existing) {
                await ModelManager.AuthItem.update(
                    {
                        type: item.type,
                        description: item.description ?? null,
                        rule_name: ruleName
                    },
                    { where: { name: item.name } }
                );
            } else {
                await ModelManager.AuthItem.save({
                    name: item.name,
                    type: item.type,
                    description: item.description ?? null,
                    rule_name: ruleName
                });
            }
        } else {
            this.items[item.name] = {
                ...item,
                ruleName,
                rule_name: ruleName
            };
        }

        this.invalidateCache();
        return true;
    }

    public async update(name: string, item: Partial<RbacItem>): Promise<boolean> {
        const existing = await this.getItem(name);
        if (!existing) {
            throw new InvalidArgumentException(`Unable to update item "${name}": item not found.`);
        }
        const ruleName = item.ruleName ?? item.rule_name ?? existing.ruleName ?? existing.rule_name ?? null;
        const newName = item.name ?? name;

        if (this.isDbMode()) {
            await ModelManager.AuthItem.update(
                {
                    name: newName,
                    type: item.type ?? existing.type,
                    description: item.description ?? existing.description ?? null,
                    rule_name: ruleName
                },
                { where: { name } }
            );
        } else {
            const updated: RbacItem = {
                ...existing,
                ...item,
                name: newName,
                ruleName,
                rule_name: ruleName
            };
            delete this.items[name];
            this.items[newName] = updated;
        }

        this.invalidateCache();
        return true;
    }

    public async remove(object: Role | Permission | RuleInterface | string): Promise<boolean> {
        if (typeof object !== "string" && this.isRuleObject(object)) {
            return this.removeRule(object.name);
        }
        const name = typeof object === "string" ? object : object.name;
        return this.removeItem(name);
    }

    protected async removeItem(name: string): Promise<boolean> {
        if (!name) return false;

        if (this.isDbMode()) {
            await ModelManager.AuthItemChild.delete({ where: { parent: name } });
            await ModelManager.AuthItemChild.delete({ where: { child: name } });
            await ModelManager.AuthAssignment.delete({ where: { item_name: name } });
            await ModelManager.AuthItem.delete({ where: { name } });
        } else {
            delete this.items[name];
            delete this.parents[name];
            for (const p of Object.keys(this.parents)) {
                this.parents[p] = this.parents[p].filter(c => c !== name);
            }
            for (const uid of Object.keys(this.userAssignments)) {
                delete this.userAssignments[uid][name];
            }
        }

        this.invalidateCache();
        return true;
    }

    // =========================================================================
    // 3. Rule Registry Management
    // =========================================================================

    protected isRuleObject(obj: any): obj is RuleInterface {
        return Boolean(obj && typeof obj === "object" && typeof obj.execute === "function" && typeof obj.name === "string");
    }

    public async addRule(rule: RuleInterface): Promise<boolean> {
        if (!rule || !rule.name || typeof rule.execute !== "function") {
            throw new InvalidArgumentException("Invalid RBAC Rule: must implement name and execute().");
        }
        this.rules[rule.name] = rule;
        return true;
    }

    public async getRule(name: string): Promise<RuleInterface | null> {
        return this.rules[name] ?? null;
    }

    public async getRules(): Promise<Record<string, RuleInterface>> {
        return { ...this.rules };
    }

    public async removeRule(ruleOrName: string | RuleInterface): Promise<boolean> {
        const name = typeof ruleOrName === "string" ? ruleOrName : ruleOrName.name;
        if (!this.rules[name]) return false;
        delete this.rules[name];
        return true;
    }

    // =========================================================================
    // 4. Hierarchy Management (Parent - Child & Loop Detection)
    // =========================================================================

    protected extractItemName(item: string | RbacItem): string {
        return typeof item === "string" ? item : item.name;
    }

    /**
     * Checks the possibility of adding a child to a parent:
     * - An item cannot be a child of itself.
     * - A Permission cannot have a Role as a child (NIST RBAC constraint).
     * - Adding the child must not create a circular dependency loop.
     */
    public async canAddChild(parent: string | RbacItem, child: string | RbacItem): Promise<boolean> {
        const parentName = this.extractItemName(parent);
        const childName = this.extractItemName(child);

        if (!parentName || !childName || parentName === childName) {
            return false;
        }

        const parentItem = await this.getItem(parentName);
        const childItem = await this.getItem(childName);
        if (!parentItem || !childItem) {
            return false;
        }

        if (parentItem.type === AuthManager.TYPE_PERMISSION && childItem.type === AuthManager.TYPE_ROLE) {
            return false;
        }

        return !(await this.detectLoop(parentName, childName));
    }

    /**
     * Checks whether adding `childName` to `parentName` would create a cycle in the hierarchy.
     */
    public async detectLoop(parentName: string, childName: string): Promise<boolean> {
        if (childName === parentName) {
            return true;
        }
        const childrenList = await this.getChildrenList();
        const childrenOfChild = childrenList[childName] || [];
        for (const grandChild of childrenOfChild) {
            if (await this.detectLoop(parentName, grandChild)) {
                return true;
            }
        }
        return false;
    }

    public async hasChild(parent: string | RbacItem, child: string | RbacItem): Promise<boolean> {
        const parentName = this.extractItemName(parent);
        const childName = this.extractItemName(child);

        if (this.isDbMode()) {
            const row = await ModelManager.AuthItemChild.findOne({
                where: { parent: parentName, child: childName }
            });
            return Boolean(row);
        } else {
            return Boolean(this.parents[parentName]?.includes(childName));
        }
    }

    public async addChild(parent: string | RbacItem, child: string | RbacItem): Promise<boolean> {
        const parentName = this.extractItemName(parent);
        const childName = this.extractItemName(child);

        if (parentName === childName) {
            throw new InvalidArgumentException(`Cannot add "${parentName}" as a child of itself.`);
        }

        const parentItem = await this.getItem(parentName);
        const childItem = await this.getItem(childName);

        if (!parentItem) {
            throw new InvalidArgumentException(`Parent item "${parentName}" does not exist.`);
        }
        if (!childItem) {
            throw new InvalidArgumentException(`Child item "${childName}" does not exist.`);
        }

        if (parentItem.type === AuthManager.TYPE_PERMISSION && childItem.type === AuthManager.TYPE_ROLE) {
            throw new InvalidArgumentException(`Cannot add a role "${childName}" as a child of a permission "${parentName}".`);
        }

        if (await this.detectLoop(parentName, childName)) {
            throw new InvalidArgumentException(`Cannot add "${childName}" as a child of "${parentName}". A loop has been detected.`);
        }

        if (await this.hasChild(parentName, childName)) {
            return true;
        }

        if (this.isDbMode()) {
            await ModelManager.AuthItemChild.save({
                parent: parentName,
                child: childName
            });
        } else {
            if (!this.parents[parentName]) {
                this.parents[parentName] = [];
            }
            this.parents[parentName].push(childName);
        }

        this.invalidateCache();
        return true;
    }

    public async removeChild(parent: string | RbacItem, child: string | RbacItem): Promise<boolean> {
        const parentName = this.extractItemName(parent);
        const childName = this.extractItemName(child);

        if (this.isDbMode()) {
            const deleted = await ModelManager.AuthItemChild.delete({
                where: { parent: parentName, child: childName }
            });
            this.invalidateCache();
            return Boolean(deleted);
        } else {
            if (!this.parents[parentName]) return false;
            const before = this.parents[parentName].length;
            this.parents[parentName] = this.parents[parentName].filter(c => c !== childName);
            this.invalidateCache();
            return this.parents[parentName].length < before;
        }
    }

    public async removeChildren(parent: string | RbacItem): Promise<boolean> {
        const parentName = this.extractItemName(parent);

        if (this.isDbMode()) {
            const deleted = await ModelManager.AuthItemChild.delete({
                where: { parent: parentName }
            });
            this.invalidateCache();
            return Boolean(deleted);
        } else {
            const had = Boolean(this.parents[parentName]?.length);
            delete this.parents[parentName];
            this.invalidateCache();
            return had;
        }
    }

    public async getChildren(name: string): Promise<Record<string, RbacItem>> {
        const childrenList = await this.getChildrenList();
        const directChildren = childrenList[name] || [];
        const result: Record<string, RbacItem> = {};
        for (const childName of directChildren) {
            const item = await this.getItem(childName);
            if (item) {
                result[childName] = this.normalizeItem(item);
            }
        }
        return result;
    }

    // =========================================================================
    // 5. Assignment Management (Assign / Revoke)
    // =========================================================================

    public async assign(roleOrPermission: string | RbacItem, userId: string | number): Promise<Assignment> {
        const itemName = this.extractItemName(roleOrPermission);
        const uid = userId?.toString();
        if (this.isEmptyUserId(uid)) {
            throw new InvalidArgumentException("User ID cannot be empty when assigning an RBAC item.");
        }

        const item = await this.getItem(itemName);
        if (!item) {
            throw new InvalidArgumentException(`Cannot assign "${itemName}": RBAC item does not exist.`);
        }

        const assignment: Assignment = {
            userId: uid,
            itemName,
            user_id: uid,
            item_name: itemName,
            createdAt: new Date()
        };

        if (this.isDbMode()) {
            const existing = await ModelManager.AuthAssignment.findOne({
                where: { user_id: uid, item_name: itemName }
            });
            if (!existing) {
                await ModelManager.AuthAssignment.save({
                    user_id: uid,
                    item_name: itemName
                });
            }
        } else {
            if (!this.userAssignments[uid]) {
                this.userAssignments[uid] = {};
            }
            this.userAssignments[uid][itemName] = assignment;
        }

        this.invalidateCache(uid);
        return assignment;
    }

    public async revoke(roleOrPermission: string | RbacItem, userId: string | number): Promise<boolean> {
        const itemName = this.extractItemName(roleOrPermission);
        const uid = userId?.toString();
        if (this.isEmptyUserId(uid)) {
            return false;
        }

        if (this.isDbMode()) {
            const deleted = await ModelManager.AuthAssignment.delete({
                where: { user_id: uid, item_name: itemName }
            });
            this.invalidateCache(uid);
            return Boolean(deleted);
        } else {
            const existed = Boolean(this.userAssignments[uid]?.[itemName]);
            if (this.userAssignments[uid]) {
                delete this.userAssignments[uid][itemName];
            }
            this.invalidateCache(uid);
            return existed;
        }
    }

    public async revokeAll(userId: string | number): Promise<boolean> {
        const uid = userId?.toString();
        if (this.isEmptyUserId(uid)) {
            return false;
        }

        if (this.isDbMode()) {
            const deleted = await ModelManager.AuthAssignment.delete({
                where: { user_id: uid }
            });
            this.invalidateCache(uid);
            return Boolean(deleted);
        } else {
            const existed = Boolean(this.userAssignments[uid]);
            delete this.userAssignments[uid];
            this.invalidateCache(uid);
            return existed;
        }
    }

    // =========================================================================
    // 6. Bulk Clear Operations
    // =========================================================================

    public async removeAll(): Promise<void> {
        await this.removeAllAssignments();
        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            await ModelManager.AuthItemChild.delete({ where: {} });
            await ModelManager.AuthItem.delete({ where: {} });
        } else {
            this.parents = {};
            this.items = {};
        }
        this.rules = {};
        this.invalidateCache();
    }

    public async removeAllPermissions(): Promise<void> {
        const perms = await this.getPermissions();
        for (const name of Object.keys(perms)) {
            await this.removeItem(name);
        }
    }

    public async removeAllRoles(): Promise<void> {
        const roles = await this.getRoles();
        for (const name of Object.keys(roles)) {
            await this.removeItem(name);
        }
    }

    public async removeAllRules(): Promise<void> {
        this.rules = {};
    }

    public async removeAllAssignments(): Promise<void> {
        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            await ModelManager.AuthAssignment.delete({ where: {} });
        } else {
            this.userAssignments = {};
        }
        this.invalidateCache();
    }

    // =========================================================================
    // 7. Query Methods (Roles, Permissions, Assignments)
    // =========================================================================

    protected normalizeItem(raw: any): RbacItem {
        if (!raw) return raw;
        const data = raw.dataValues ? raw.dataValues : raw;
        return {
            ...data,
            ruleName: data.ruleName ?? data.rule_name ?? null,
            rule_name: data.rule_name ?? data.ruleName ?? null
        };
    }

    public async getItem(name: string): Promise<RbacItem | null> {
        if (!name) return null;

        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            const found = await ModelManager.AuthItem.findOne({ where: { name } });
            return found ? this.normalizeItem(found) : null;
        } else {
            return this.items[name] ? this.normalizeItem(this.items[name]) : null;
        }
    }

    public async getItems(type?: number): Promise<Record<string, RbacItem>> {
        const result: Record<string, RbacItem> = {};

        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            const where = type !== undefined ? { type } : {};
            const rows = await ModelManager.AuthItem.findAll({ where });
            if (rows) {
                rows.forEach((row: any) => {
                    const normalized = this.normalizeItem(row);
                    result[normalized.name] = normalized;
                });
            }
        } else {
            for (const name of Object.keys(this.items)) {
                const item = this.items[name];
                if (type === undefined || item.type === type) {
                    result[name] = this.normalizeItem(item);
                }
            }
        }

        return result;
    }

    public async getRole(name: string): Promise<Role | null> {
        const item = await this.getItem(name);
        return item && item.type === AuthManager.TYPE_ROLE ? (item as Role) : null;
    }

    public async getRoles(): Promise<Record<string, Role>> {
        return (await this.getItems(AuthManager.TYPE_ROLE)) as Record<string, Role>;
    }

    public async getPermission(name: string): Promise<Permission | null> {
        const item = await this.getItem(name);
        return item && item.type === AuthManager.TYPE_PERMISSION ? (item as Permission) : null;
    }

    public async getPermissions(): Promise<Record<string, Permission>> {
        return (await this.getItems(AuthManager.TYPE_PERMISSION)) as Record<string, Permission>;
    }

    public async getRolesByUser(userId: string | number): Promise<Record<string, Role>> {
        if (userId === null || userId === undefined || this.isEmptyUserId(userId.toString())) {
            return {};
        }

        const roles: Record<string, Role> = {};
        const assignments = await this.getAssignments(userId);
        const childrenList = await this.getChildrenList();
        const reached: { result: Record<string, boolean> } = { result: {} };

        for (const itemName of Object.keys(assignments)) {
            reached.result[itemName] = true;
            this.getChildrenRecursive(itemName, childrenList, reached);
        }

        for (const defRole of this.defaultRoles) {
            reached.result[defRole] = true;
            this.getChildrenRecursive(defRole, childrenList, reached);
        }

        const reachedNames = Object.keys(reached.result);
        if (reachedNames.length === 0) {
            return {};
        }

        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            const rows = await ModelManager.AuthItem.findAll({
                where: {
                    type: AuthManager.TYPE_ROLE,
                    name: reachedNames
                }
            });
            for (const row of rows || []) {
                const role = this.normalizeItem(row) as Role;
                roles[role.name] = role;
            }
        } else {
            for (const itemName of reachedNames) {
                const role = await this.getRole(itemName);
                if (role) {
                    roles[role.name] = role;
                }
            }
        }

        return roles;
    }

    public async getChildRoles(roleName: string): Promise<Record<string, Role>> {
        const role = await this.getRole(roleName);
        if (role === null) {
            throw new InvalidArgumentException(`Role "${roleName}" not found.`);
        }

        const result: any = { result: {} };
        await this.getChildrenRecursive(roleName, await this.getChildrenList(), result);

        const roles: Record<string, Role> = { [roleName]: role };
        const allRoles = await this.getRoles();
        Utils.forEach(allRoles, (item: Role) => {
            if (result.result[item.name]) {
                roles[item.name] = item;
            }
        });

        return roles;
    }

    public async getPermissionsByRole(roleName: string): Promise<Record<string, Permission>> {
        const childrenList = await this.getChildrenList();
        const result: any = { result: {} };
        const permissions: Record<string, Permission> = {};

        this.getChildrenRecursive(roleName, childrenList, result);
        if (Utils.isEmpty(result.result)) {
            return {};
        }

        if (this.isDbMode()) {
            const itemResult = await ModelManager.AuthItem.findAll({
                where: {
                    type: AuthManager.TYPE_PERMISSION,
                    name: Object.keys(result.result)
                }
            });
            for (const itemElement of itemResult) {
                permissions[itemElement.name] = this.normalizeItem(itemElement) as Permission;
            }
        } else {
            for (const childName of Object.keys(result.result)) {
                const perm = await this.getPermission(childName);
                if (perm) {
                    permissions[childName] = perm;
                }
            }
        }

        return permissions;
    }

    public async getPermissionsByUser(userId: string | number): Promise<Record<string, Permission>> {
        if (userId === null || userId === undefined || this.isEmptyUserId(userId.toString())) {
            return {};
        }

        const directPermission = await this.getDirectPermissionsByUser(userId);
        const inheritedPermission = await this.getInheritedPermissionsByUser(userId);

        return { ...directPermission, ...inheritedPermission };
    }

    protected async getDirectPermissionsByUser(userId: string | number): Promise<Record<string, Permission>> {
        const permissions: Record<string, Permission> = {};
        const assignments = await this.getAssignments(userId);
        const assignedNames = Object.keys(assignments);

        if (assignedNames.length === 0) {
            return {};
        }

        if (this.isDbMode()) {
            this.ensureRbacModelsRegistered();
            const rows = await ModelManager.AuthItem.findAll({
                where: {
                    type: AuthManager.TYPE_PERMISSION,
                    name: assignedNames
                }
            });
            for (const row of rows || []) {
                const perm = this.normalizeItem(row) as Permission;
                permissions[perm.name] = perm;
            }
        } else {
            for (const itemName of assignedNames) {
                const perm = await this.getPermission(itemName);
                if (perm) {
                    permissions[perm.name] = perm;
                }
            }
        }

        return permissions;
    }

    protected async getInheritedPermissionsByUser(userId: string | number): Promise<Record<string, Permission>> {
        const childrenList = await this.getChildrenList();
        const result: any = { result: {} };
        const permissions: Record<string, Permission> = {};

        const assignments = await this.getAssignments(userId);
        for (const itemName of Object.keys(assignments)) {
            this.getChildrenRecursive(itemName, childrenList, result);
        }
        for (const defRole of this.defaultRoles) {
            this.getChildrenRecursive(defRole, childrenList, result);
        }

        if (Utils.isEmpty(result.result)) {
            return {};
        }

        if (this.isDbMode()) {
            const itemResult = await ModelManager.AuthItem.findAll({
                where: {
                    type: AuthManager.TYPE_PERMISSION,
                    name: Object.keys(result.result)
                }
            });
            for (const itemElement of itemResult) {
                permissions[itemElement.name] = this.normalizeItem(itemElement) as Permission;
            }
        } else {
            for (const name of Object.keys(result.result)) {
                const perm = await this.getPermission(name);
                if (perm) {
                    permissions[name] = perm;
                }
            }
        }

        return permissions;
    }

    public async getItemsByUser(userId: string | number) {
        if (this.isDbMode()) {
            return await ModelManager.AuthAssignment.findAll({
                where: {
                    user_id: userId.toString()
                },
                include: [
                    {
                        model: ModelManager.AuthItem.model()
                    }
                ]
            });
        } else {
            const assignments = await this.getAssignments(userId);
            return Object.keys(assignments).map(name => this.items[name]).filter(Boolean);
        }
    }

    public async getUserIdsByRole(roleName: string): Promise<string[]> {
        if (!roleName) return [];

        if (this.isDbMode()) {
            const rows = await ModelManager.AuthAssignment.findAll({
                where: { item_name: roleName },
                attributes: ["user_id"]
            });
            return rows.map((r: any) => String(r.user_id ?? r.dataValues?.user_id));
        } else {
            const userIds: string[] = [];
            for (const uid of Object.keys(this.userAssignments)) {
                if (this.userAssignments[uid][roleName]) {
                    userIds.push(uid);
                }
            }
            return userIds;
        }
    }

    protected getChildrenRecursive(name: string, childrenList: Record<string, string[]>, model: { result: Record<string, boolean> }) {
        if (childrenList[name]) {
            for (const child of childrenList[name]) {
                if (!model.result[child]) {
                    model.result[child] = true;
                    this.getChildrenRecursive(child, childrenList, model);
                }
            }
        }
    }

    public async getAssignment(roleName: string, userId: string | number): Promise<Assignment | null> {
        if (userId === null || userId === undefined || this.isEmptyUserId(userId.toString())) {
            return null;
        }
        const uid = userId.toString();

        if (this.isDbMode()) {
            const row = await ModelManager.AuthAssignment.findOne({
                where: { user_id: uid, item_name: roleName }
            });
            if (!row) return null;
            return {
                userId: uid,
                itemName: roleName,
                user_id: uid,
                item_name: roleName
            };
        } else {
            return this.userAssignments[uid]?.[roleName] ?? null;
        }
    }

    public async getAssignments(userId: string | number): Promise<Record<string, Assignment>> {
        if (userId === null || userId === undefined || this.isEmptyUserId(userId.toString())) {
            return {};
        }
        const uid = userId.toString();
        const assignments: Record<string, Assignment> = {};

        if (this.isDbMode()) {
            try {
                this.ensureRbacModelsRegistered();
                const rows = await ModelManager.AuthAssignment.findAll({ where: { user_id: uid } });
                for (const a of rows) {
                    const itemName = a.item_name ?? a.dataValues?.item_name;
                    assignments[itemName] = a;
                }
            } catch (_e) {
                throw new InvalidConfigException("The user application component and RBAC tables must be available to specify roles in AccessRule.");
            }
        } else {
            return { ...(this.userAssignments[uid] || {}) };
        }

        return assignments;
    }

    protected async getParentNames(childName: string): Promise<string[]> {
        if (this.isDbMode()) {
            const parents = await ModelManager.AuthItemChild.findAll({
                attributes: ["parent"],
                where: { child: childName }
            });
            return parents.map((p: any) => p.parent ?? p.dataValues?.parent);
        } else {
            const result: string[] = [];
            for (const parent of Object.keys(this.parents)) {
                if (this.parents[parent]?.includes(childName)) {
                    result.push(parent);
                }
            }
            return result;
        }
    }

    protected async getChildrenList(): Promise<Record<string, string[]>> {
        if (this.isDbMode()) {
            const items = await ModelManager.AuthItemChild.findAll();
            const parents: Record<string, string[]> = {};
            for (const item of items) {
                const p = item.parent ?? item.dataValues?.parent;
                const c = item.child ?? item.dataValues?.child;
                parents[p] = Utils.concat(parents[p] || [], [c]);
            }
            return parents;
        } else {
            const copy: Record<string, string[]> = {};
            for (const p of Object.keys(this.parents)) {
                copy[p] = [...this.parents[p]];
            }
            return copy;
        }
    }

    protected isEmptyUserId(userId: string): boolean {
        return !userId || userId === "";
    }

    protected hasNoAssignments(assignments: Record<string, any>): boolean {
        return Utils.isEmpty(assignments) && Utils.isEmpty(this.defaultRoles);
    }
}
