/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */
import { Request, Response } from "../index";
import { Utils } from "../requiments/Utils";
import { CBaseObject } from "./CBaseObject";
import BaseChyz from "../BaseChyz";

export class ActionFilter extends CBaseObject {

    /**
     * @var string[] list of action IDs or method names that this filter should apply to.
     */
    public only: string[] = [];

    /**
     * @var string[] list of action IDs or method names that this filter should not apply to.
     * @see only
     */
    public except: string[] = [];

    public init() {
        super.init();
    }

    /**
     * @param route
     * @param req
     * @param res
     */
    public async beforeFilter(route: any, req: Request, res: Response): Promise<boolean> {
        BaseChyz.debug("Controller->beforeFilter", route);

        if (!this.isActive(route)) {
            return true;
        }

        const result = await this.beforeAction(route, req, res);
        return result !== false;
    }

    /**
     * This method is invoked right before an action is to be executed (after all possible filters.)
     * You may override this method to do last-minute preparation for the action.
     */
    public async beforeAction(route: any, req: Request, res: Response): Promise<boolean> {
        return true;
    }

    /**
     * Helper to match an action against a pattern (checks route.id, normalized path, and methodName).
     */
    public static matchesActionPattern(action: any, pattern: string): boolean {
        if (!action || !pattern) return false;
        const cleanPattern = String(pattern).replace(/^\/+/, "");
        const candidates = new Set<string>();

        if (action.id) {
            candidates.add(String(action.id));
            candidates.add(String(action.id).replace(/^\/+/, ""));
        }
        if (action.path) {
            candidates.add(String(action.path));
            candidates.add(String(action.path).replace(/^\/+/, ""));
        }
        if (action.methodName) {
            candidates.add(String(action.methodName));
        }

        for (const candidate of candidates) {
            if (
                candidate === pattern ||
                candidate === cleanPattern ||
                Utils.matchWildcard(pattern, candidate) ||
                Utils.matchWildcard(cleanPattern, candidate)
            ) {
                return true;
            }
        }
        return false;
    }

    /**
     * Returns a value indicating whether the filter is active for the given action.
     */
    protected isActive(action: any): boolean {
        let onlyMatch = true;
        let exceptMatch = false;

        if (!Utils.isEmpty(this.only)) {
            onlyMatch = false;
            for (const pattern of this.only) {
                if (ActionFilter.matchesActionPattern(action, pattern)) {
                    onlyMatch = true;
                    break;
                }
            }
        }

        if (!Utils.isEmpty(this.except)) {
            for (const pattern of this.except) {
                if (ActionFilter.matchesActionPattern(action, pattern)) {
                    exceptMatch = true;
                    break;
                }
            }
        }

        return !exceptMatch && onlyMatch;
    }
}
