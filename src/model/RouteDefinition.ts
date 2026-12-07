/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

export interface RouteDefinition {
    // Action ID (normalized route identifier)
    id: string;
    // Path to our route
    path: string;
    // HTTP Request method (get, post, ...)
    requestMethod: 'get' | 'post' | 'delete' | 'options' | 'put' | 'patch' | 'head';
    // Method name within our class responsible for this route
    methodName: string;
}
