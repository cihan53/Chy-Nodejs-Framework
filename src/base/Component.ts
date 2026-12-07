/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import { CBaseObject } from "./CBaseObject";
import { ActionFilter } from "./ActionFilter";
import { Utils } from "../requiments/Utils";

export class Component extends CBaseObject {

    /**
     * @var Record<string, ActionFilter> | null the attached behaviors (behavior name => behavior).
     */
    private _behaviors: Record<string, ActionFilter> | null = null;

    /**
     * Returns a list of behaviors that this component should behave as.
     */
    public behaviors(): any {
        return [];
    }

    get getBehaviors(): Record<string, ActionFilter> {
        this.ensureBehaviors();
        return this._behaviors!;
    }

    /**
     * Returns the named behavior object.
     */
    public getBehavior(name: string): ActionFilter | null {
        this.ensureBehaviors();
        return this._behaviors?.[name] ?? null;
    }

    /**
     * Makes sure that the behaviors declared in [[behaviors()]] are attached to this component.
     */
    public ensureBehaviors(): void {
        if (this._behaviors === null) {
            this._behaviors = {};
            const declared = this.behaviors();
            if (Array.isArray(declared) && declared.length > 0) {
                declared.forEach((behaviorGroup: any) => {
                    Object.keys(behaviorGroup).forEach((name: string) => {
                        this.attachBehaviorInternal(name, behaviorGroup);
                    });
                });
            } else if (declared && typeof declared === "object" && !Array.isArray(declared)) {
                Object.keys(declared).forEach((name: string) => {
                    this.attachBehaviorInternal(name, declared);
                });
            }
        }
    }

    private attachBehaviorInternal(name: string, behaviorGroup: any) {
        if (this._behaviors && !Object.prototype.hasOwnProperty.call(this._behaviors, name)) {
            const config = behaviorGroup[name];
            if (config && config.class) {
                const beh = Utils.createObject(new config.class(), config);
                beh.init();
                this._behaviors[name] = beh;
            }
        }
        return behaviorGroup;
    }
}
