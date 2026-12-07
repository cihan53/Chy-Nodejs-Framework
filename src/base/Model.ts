/*
 * Copyright (c) 2021. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import BaseChyz from "../BaseChyz";
import {Utils} from "../requiments/Utils";
import {Component} from "./Component";
import {InvalidConfigException} from "./InvalidConfigException";
import {
    DatabaseError,
    ExclusionConstraintError,
    ForeignKeyConstraintError,
    Model as SModel,
    QueryOptions,
    QueryOptionsWithType,
    QueryTypes,
    Sequelize,
    TimeoutError,
    UniqueConstraintError,
    ValidationError,
} from "sequelize";
import {Exception} from "./db/Exception";
import {DataErrorDbException} from "./DataErrorDbException";

export {DataTypes, NOW} from "sequelize";


export interface Relation {
    [key: string]: any;

    type: "hasOne" | "hasMany" | "belongsToMany" | "belongsTo",
    allowNull?: boolean,
    sourceKey?: string,
    targetKey?: string,
    model: SModel,
    foreignKey: string,
    otherKey?: string,
    name?: string,
    through?: any,
    as?: string,
    on?: any,
    scope?: any,
    constraints?: boolean
}

/**
 * ValidateMe.init({
 bar: {
 type: Sequelize.STRING,
 validate: {
 is: ["^[a-z]+$",'i'],     // will only allow letters
 is: /^[a-z]+$/i,          // same as the previous example using real RegExp
 not: ["[a-z]",'i'],       // will not allow letters
 isEmail: true,            // checks for email format (foo@bar.com)
 isUrl: true,              // checks for url format (http://foo.com)
 isIP: true,               // checks for IPv4 (129.89.23.1) or IPv6 format
 isIPv4: true,             // checks for IPv4 (129.89.23.1)
 isIPv6: true,             // checks for IPv6 format
 isAlpha: true,            // will only allow letters
 isAlphanumeric: true,     // will only allow alphanumeric characters, so "_abc" will fail
 isNumeric: true,          // will only allow numbers
 isInt: true,              // checks for valid integers
 isFloat: true,            // checks for valid floating point numbers
 isDecimal: true,          // checks for any numbers
 isLowercase: true,        // checks for lowercase
 isUppercase: true,        // checks for uppercase
 notNull: true,            // won't allow null
 isNull: true,             // only allows null
 notEmpty: true,           // don't allow empty strings
 equals: 'specific value', // only allow a specific value
 contains: 'foo',          // force specific substrings
 notIn: [['foo', 'bar']],  // check the value is not one of these
 isIn: [['foo', 'bar']],   // check the value is one of these
 notContains: 'bar',       // don't allow specific substrings
 len: [2,10],              // only allow values with length between 2 and 10
 isUUID: 4,                // only allow uuids
 isDate: true,             // only allow date strings
 isAfter: "2011-11-05",    // only allow date strings after a specific date
 isBefore: "2011-11-05",   // only allow date strings before a specific date
 max: 23,                  // only allow values <= 23
 min: 23,                  // only allow values >= 23
 isCreditCard: true,       // check for valid credit card numbers

 // Examples of custom validators:
 isEven(value) {
 if (parseInt(value) % 2 !== 0) {
 throw new Error('Only even values are allowed!');
 }
 }
 isGreaterThanOtherField(value) {
 if (parseInt(value) <= parseInt(this.otherField)) {
 throw new Error('Bar must be greater than otherField.');
 }
 }
 }
 }
 }, { sequelize });
 */

export class Model extends Component {
    _provider: any;
    _register: any;
    private readonly _tableName: string;
    private _model: any;
    private _attributes: any = {};
    private _bulkAttributes: Array<Record<string, any>> = [];
    private _errors: any = {}


    constructor(sequelize?: IDBDatabase) {
        super();
        this._tableName = this.alias();

        BaseChyz.debug("Model constructor", this._tableName)
        // this._sequelize = BaseChyz.getComponent("db").db;

        if (sequelize != null) {
            this._provider = sequelize;
        } else
            this._provider = this.getDb();


        /**
         * override query
         */
        // this._provider.query = async (sql: string | { query: string; values: unknown[] },options?: QueryOptions | QueryOptionsWithType<QueryTypes.RAW> | undefined,) => {
        //     try {
        //         console.log(this,Sequelize.prototype.query.apply(this, [sql, options]))
        //         return Sequelize.prototype.query.apply(this, [sql, options]);
        //     } catch (err: any) {
        //         console.log(err)
        //         throw new DatabaseError(err);
        //     }
        // };

        if (this._provider && !(this._provider as any).__chyzQueryWrapped) {
            (this._provider as any).__chyzQueryWrapped = true;
            this._provider.query = function (sql: string | { query: string; values: unknown[] }, options?: QueryOptions | QueryOptionsWithType<QueryTypes.RAW> | undefined,) {
                return Sequelize.prototype.query.apply(this, [sql, options]).catch((err ) => {
                    if( process.env.NODE_ENV=="development" || process.env.NODE_ENV=="dev"){
                        if( err instanceof  DatabaseError){
                            // @ts-ignore
                            delete err.parent;
                            // @ts-ignore
                            delete err.original;
                        }
                    }
                    throw new DataErrorDbException(err);
                });
            };
        }

        if (!Utils.isEmpty(this.attributes())) {
            this._model = this._provider.define(this._tableName, this.attributes(), {
                tableName: this.tableName(),
                timestamps: false,
                createdAt: false,
                updatedAt: false
            });

        } else {
            throw new InvalidConfigException(BaseChyz.t("Invalid model configuration, is not emty attributes"))
        }

        // this.init();

    }


    /**
     * Returns the database connection used by this AR class.
     * By default, the "db" application component is used as the database connection.
     * You may override this method if you want to use a different database connection.
     * @return Connection the database connection used by this AR class.
     */
    public getDb() {
        return BaseChyz.getComponent("db") ? BaseChyz.getComponent("db").db : null
    }

    public getDbConnection() {
        return BaseChyz.getComponent("db");
    }

    get provider(): any {
        return this._provider;
    }

    set provider(value: any) {
        this._provider = value;
    }


    /**
     *
     */
    get errors(): any {
        return this._errors;
    }

    set errors(value: any) {
        this._errors = value;
    }

    public init() {
        BaseChyz.debug("Model init....", this.constructor.name)
        /**
         * init buraya
         */
        BaseChyz.debug("Relation init....", this.constructor.name)
        for (const relation of this.relations()) {
            const { model: m, type, ...options } = relation;

            if (type == "hasOne") {
                this.model().hasOne(m, options);
            } else if (type == "hasMany") {
                this.model().hasMany(m, options);
            } else if (type == "belongsTo") {
                this.model().belongsTo(m, options);
            } else if (type == "belongsToMany") {
                this.model().belongsToMany(m, options);
            }
        }


    }

    public alias() {
        return this.constructor.name;
    }

    public tableName() {
        return this._tableName;
    }

    public formName() {
        return this.constructor.name;
    }

    public rules() {
        return []
    }


    public setModel(value: any) {
        this._model = value;
    }

    public model() {
        return this._model;
    }


    public async save(params = {}, options = {}) {

        this.errors = {};
        // Merge loaded attributes with explicit params without mutating caller's object
        let p = Object.assign({}, this._attributes, params);
        this._attributes = {};
        let result: any;
        try {
            result = await this.model().create(p, options)
        } catch (e: any) {
            BaseChyz.debug(`Model[${this.constructor.name}].create`, e)
            if (e instanceof ValidationError) {
                let validationErrorItems = e.errors;
                validationErrorItems.forEach(({message, path}) => {
                    // @ts-ignore
                    this._errors[path] = message
                })

                return false;
            } else if (e instanceof DatabaseError) {

            } else if (e instanceof TimeoutError) {

            } else if (e instanceof UniqueConstraintError) {

            } else if (e instanceof ForeignKeyConstraintError) {

            } else if (e instanceof ExclusionConstraintError) {

            }
            throw new Exception(e.message, this.errors, e.code);
        }

        return result;

    }

    public async bulkCreate(params?: any, options = {}) {
        this.errors = {};
        let records: any[];
        if (Array.isArray(params)) {
            records = params;
        } else if (this._bulkAttributes.length > 0) {
            records = this._bulkAttributes;
        } else if (params && Object.keys(params).length > 0) {
            records = [Object.assign({}, this._attributes, params)];
        } else {
            records = Object.keys(this._attributes).length > 0 ? [Object.assign({}, this._attributes)] : [];
        }
        this._attributes = {};
        this._bulkAttributes = [];
        let result: any;
        try {
            result = await this.model().bulkCreate(records, options)
        } catch (e: any) {
            BaseChyz.debug(`Model[${this.constructor.name}].bulkCreate`, e)
            if (e instanceof ValidationError) {
                let validationErrorItems = e.errors;
                validationErrorItems.forEach(({message, path}) => {
                    // @ts-ignore
                    this._errors[path] = message
                })

                return false;
            }
            throw new Exception(e.message, this.errors, e.code);
        }

        return result;

    }

    public async update(params = {}, options = {}) {
        this.errors = {};
        let p = Object.assign({}, this._attributes, params);
        this._attributes = {};
        try {
            return await this.model().update(p, options);
        } catch (e: any) {
            BaseChyz.debug(`Model[${this.constructor.name}].update`, e);
            if (e instanceof ValidationError) {
                e.errors.forEach(({ message, path }) => {
                    // @ts-ignore
                    this._errors[path] = message;
                });
                return false;
            }
            throw new Exception(e.message, this.errors, e.code);
        }
    }

    public async upsert(params = {}, options = {}) {
        this.errors = {};
        const p = Object.assign({}, this._attributes, params);
        this._attributes = {};
        return await this.model().upsert(p, options);
    }

    public delete(params = {}, options = {}) {
        this.errors = {};
        const destroyOptions = Object.assign({}, params, options);
        return this.model().destroy(destroyOptions)
    }

    /**
     * As there are often use cases in which it is just easier to execute raw / already prepared SQL queries, you can use the sequelize.query method.
     *
     * By default the function will return two arguments - a results array, and an object containing metadata (such as amount of affected rows, etc). Note that since this is a raw query, the metadata are dialect specific. Some dialects return the metadata "within" the results object (as properties on an array). However, two arguments will always be returned, but for MSSQL and MySQL it will be two references to the same object.
     *
     * const [results, metadata] = await sequelize.query("UPDATE users SET y = 42 WHERE x = 12");
     * // Results will be an empty array and metadata will contain the number of affected rows.
     *
     * In cases where you don't need to access the metadata you can pass in a query type to tell sequelize how to format the results. For example, for a simple select query you could do:
     *
     * const { QueryTypes } = require('@sequelize/core');
     * const users = await sequelize.query("SELECT * FROM `users`", { type: QueryTypes.SELECT });
     * // We didn't need to destructure the result here - the results were returned directly
     *
     * Several other query types are available. Peek into the source for details.
     *
     * A second option is the model. If you pass a model the returned data will be instances of that model.
     *
     * // Callee is the model definition. This allows you to easily map a query to a predefined model
     * const projects = await sequelize.query('SELECT * FROM projects', {
     *   model: Projects,
     *   mapToModel: true // pass true here if you have any mapped fields
     * });
     * // Each element of `projects` is now an instance of Project
     *
     * See more options in the query API reference. Some examples:
     * ``
     * const { QueryTypes } = require('@sequelize/core');
     * await sequelize.query('SELECT 1', {
     *   // A function (or false) for logging your queries
     *   // Will get called for every SQL query that gets sent
     *   // to the server.
     *   logging: console.log,
     *
     *   // If plain is true, then sequelize will only return the first
     *   // record of the result set. In case of false it will return all records.
     *   plain: false,
     *
     *   // Set this to true if you don't have a model definition for your query.
     *   raw: false,
     *
     *   // The type of query you are executing. The query type affects how results are formatted before they are passed back.
     *   type: QueryTypes.SELECT
     * });
     *``
     * // Note the second argument being null!
     * // Even if we declared a callee here, the raw: true would
     * // supersede and return a raw object.
     * console.log(await sequelize.query('SELECT * FROM projects', { raw: true }));
     *
     * ##"Dotted" attributes and the nest option
     *
     * If an attribute name of the table contains dots, the resulting objects can become nested objects by setting the nest: true option. This is achieved with dottie.js under the hood. See below:
     *
     *     Without nest: true:
     * ``
     *     const { QueryTypes } = require('@sequelize/core');
     *     const records = await sequelize.query('select 1 as `foo.bar.baz`', {
     *       type: QueryTypes.SELECT
     *     });
     *     console.log(JSON.stringify(records[0], null, 2));
     *
     *     {
     *       "foo.bar.baz": 1
     *     }
     *
     *     With nest: true:
     *
     *     const { QueryTypes } = require('@sequelize/core');
     *     const records = await sequelize.query('select 1 as `foo.bar.baz`', {
     *       nest: true,
     *       type: QueryTypes.SELECT
     *     });
     *     console.log(JSON.stringify(records[0], null, 2));
     *
     *     {
     *       "foo": {
     *         "bar": {
     *           "baz": 1
     *         }
     *       }
     *     }
     * ``
     * ##Replacements
     *
     * Replacements in a query can be done in two different ways, either using named parameters (starting with :), or unnamed, represented by a ?. Replacements are passed in the options object.
     *
     *     If an array is passed, ? will be replaced in the order that they appear in the array
     *     If an object is passed, :key will be replaced with the keys from that object. If the object contains keys not found in the query or vice versa, an exception will be thrown.
     * ``
     * const { QueryTypes } = require('@sequelize/core');
     *
     * await sequelize.query(
     *   'SELECT * FROM projects WHERE status = ?',
     *   {
     *     replacements: ['active'],
     *     type: QueryTypes.SELECT
     *   }
     * );
     *
     * await sequelize.query(
     *   'SELECT * FROM projects WHERE status = :status',
     *   {
     *     replacements: { status: 'active' },
     *     type: QueryTypes.SELECT
     *   }
     * );
     * ``
     * Array replacements will automatically be handled, the following query searches for projects where the status matches an array of values.
     * ``
     * const { QueryTypes } = require('@sequelize/core');
     *
     * await sequelize.query(
     *   'SELECT * FROM projects WHERE status IN(:status)',
     *   {
     *     replacements: { status: ['active', 'inactive'] },
     *     type: QueryTypes.SELECT
     *   }
     * );
     * ``
     * To use the wildcard operator %, append it to your replacement. The following query matches users with names that start with 'ben'.
     * ``
     * const { QueryTypes } = require('@sequelize/core');
     *
     * await sequelize.query(
     *   'SELECT * FROM users WHERE name LIKE :search_name',
     *   {
     *     replacements: { search_name: 'ben%' },
     *     type: QueryTypes.SELECT
     *   }
     * ); ``
     *
     * ##Bind Parameter
     *
     * Bind parameters are like replacements. Except replacements are escaped and inserted into the query by sequelize before the query is sent to the database, while bind parameters are sent to the database outside the SQL query text. A query can have either bind parameters or replacements. Bind parameters are referred to by either $1, $2, ... (numeric) or $key (alpha-numeric). This is independent of the dialect.
     *
     *     If an array is passed, $1 is bound to the 1st element in the array (bind[0])
     *     If an object is passed, $key is bound to object['key']. Each key must begin with a non-numeric char. $1 is not a valid key, even if object['1'] exists.
     *     In either case $$ can be used to escape a literal $ sign.
     *
     * The array or object must contain all bound values or Sequelize will throw an exception. This applies even to cases in which the database may ignore the bound parameter.
     *
     * The database may add further restrictions to this. Bind parameters cannot be SQL keywords, nor table or column names. They are also ignored in quoted text or data. In PostgreSQL it may also be needed to typecast them, if the type cannot be inferred from the context $1::varchar.
     *``
     * const { QueryTypes } = require('@sequelize/core');
     *
     * await sequelize.query(
     *   'SELECT *, "text with literal $$1 and literal $$status" as t FROM projects WHERE status = $1',
     *   {
     *     bind: ['active'],
     *     type: QueryTypes.SELECT
     *   }
     * ); ``
     *
     * `` await sequelize.query(
     *   'SELECT *, "text with literal $$1 and literal $$status" as t FROM projects WHERE status = $status',
     *   {
     *     bind: { status: 'active' },
     *     type: QueryTypes.SELECT
     *   }
     * );``
     * @param query
     * @param options
     */
    public async rawQuery(query: string, options: any = {type: QueryTypes.SELECT, nest: true}) {
        this.errors = {};
        return await this._provider.query(query, options);
    }


    /**
     *
     * @param args
     */
    public findByPk(...args: any[]) {
        return this._model.findByPk(...args);
    }

    public findOrCreate(...args: any[]) {
        return this._model.findOrCreate(...args);
    }

    public findOne(...args: any[]) {
        return this._model.findOne(...args)
    }

    /**
     *
     * @param args
     */
    public findAll(...args: any[]) {
        return this._model.findAll(...args)
    }

    /**
     * return {count : number , rows: any}
     * @param args
     */
    public findAndCountAll(...args: any[]) {
        return this._model.findAndCountAll(...args)
    }

    public count(...args: any[]) {
        return this._model.count(...args);
    }

    public async exists(where: Record<string, any> = {}, options: Record<string, any> = {}): Promise<boolean> {
        const total = await this._model.count({ where, ...options });
        return total > 0;
    }

    public sum(field: string, options: Record<string, any> = {}) {
        return this._model.sum(field, options);
    }

    public min(field: string, options: Record<string, any> = {}) {
        return this._model.min(field, options);
    }

    public max(field: string, options: Record<string, any> = {}) {
        return this._model.max(field, options);
    }

    public increment(fields: string | string[] | Record<string, number>, options: Record<string, any> = {}) {
        return this._model.increment(fields, options);
    }

    public decrement(fields: string | string[] | Record<string, number>, options: Record<string, any> = {}) {
        return this._model.decrement(fields, options);
    }

    public transaction() {
        return this.getDbConnection()?.transaction();
    }


    public validate() {

    }

    /**
     *
     * @param data
     * @param formName
     */
    public load(data: any, formName: any = null) {
        let scope = formName === null ? this.formName() : formName;
        if (scope === '' && !Utils.isEmpty(data)) {
            this.setAttribute(data);
            return true;
        } else if (data[scope]) {
            this.setAttribute(data[scope]);
            return true;
        }
        return false;
    }

    public bulkLoad(data: any, formName: any = null): boolean {
        const scope = formName === null ? this.formName() : formName;
        let source: any[] | null = null;

        if (Array.isArray(data)) {
            source = data;
        } else if (scope === "" && Array.isArray(data?.items)) {
            source = data.items;
        } else if (scope && Array.isArray(data?.[scope])) {
            source = data[scope];
        }

        if (!source || source.length === 0) {
            return false;
        }

        const allowedKeys = Object.keys(this.attributes());
        this._bulkAttributes = source
            .filter((row) => row && typeof row === "object")
            .map((row) => {
                const filtered: Record<string, any> = {};
                for (const key of Object.keys(row)) {
                    if (allowedKeys.includes(key)) {
                        filtered[key] = row[key];
                    }
                }
                return filtered;
            });

        return this._bulkAttributes.length > 0;
    }

    public setAttribute(values: any, safeOnly = true) {
        if (values instanceof Object) {
            let attributes = this.attributes();
            for (const valueKey in values) {
                if (Object.keys(attributes).indexOf(valueKey) != -1) {
                    // @ts-ignore
                    BaseChyz.debug("Model[" + this.formName() + "] attributes value set ", valueKey, values[valueKey])
                    this._attributes[valueKey] = values[valueKey];
                }
            }
        }
    }

    public attributes() {
        return {}
    }

    /**
     * relation return array
     * [
     *
     * ]
     */
    public relations(): Relation[] {
        return []
    }


}
