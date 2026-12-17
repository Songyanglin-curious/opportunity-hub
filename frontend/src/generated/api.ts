// Generated from openapi.json by pnpm api:generate. Do not edit.
export interface paths {
    "/api/instance": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head: operations["Instance"];
        patch?: never;
        trace?: never;
    };
    "/api/people": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["People"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/snapshot": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["Snapshot"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/materials/{id}": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get: operations["Material"];
        put?: never;
        post?: never;
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
    "/api/actions": {
        parameters: {
            query?: never;
            header?: never;
            path?: never;
            cookie?: never;
        };
        get?: never;
        put?: never;
        post: operations["Action"];
        delete?: never;
        options?: never;
        head?: never;
        patch?: never;
        trace?: never;
    };
}
export type webhooks = Record<string, never>;
export interface components {
    schemas: {
        AccessCatalog: {
            roles: components["schemas"]["RoleDefinition"][];
            extraPermissions: components["schemas"]["Permission"][];
        };
        ActionResult: {
            /** Format: int32 */
            id: number;
        };
        Actor: {
            /** Format: int32 */
            id: number;
            name: string;
            /** Format: int32 */
            area: number;
            areaName: string;
            permissions: components["schemas"]["Permission"][];
            roles: components["schemas"]["Role"][];
            /** Format: int32 */
            primaryOwner: number;
        };
        Claim: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            projectId: number;
            /** Format: int32 */
            applicant: number;
            reason: string;
            /** Format: int32 */
            revision: number;
            /** @enum {string} */
            status: "待初审" | "待复核" | "待补充" | "未关联" | "已认定" | "未认定";
            /** @description 北京时间 */
            created: string;
            /** @description 北京时间 */
            updated: string;
        };
        Command: components["schemas"]["CommandSubmit"] | components["schemas"]["CommandAppend"] | components["schemas"]["CommandProcessLeads"] | components["schemas"]["CommandReply"] | components["schemas"]["CommandPublish"] | components["schemas"]["CommandApply"] | components["schemas"]["CommandJudge"] | components["schemas"]["CommandSetRoles"];
        CommandAppend: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "append";
            lead: components["schemas"]["Reference"];
            body: string;
            material?: components["schemas"]["Material"];
        };
        CommandApply: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "apply";
            /** Format: int32 */
            projectId: number;
            ids: number[];
            reason: string;
            /** Format: int32 */
            revision?: number;
        };
        CommandJudge: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "judge";
            claim: components["schemas"]["Reference"];
            step: components["schemas"]["Step"];
            result: components["schemas"]["Verdict"];
            body: string;
            ids?: number[];
        };
        CommandProcessLeads: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "process";
            op: components["schemas"]["Operation"];
            leads: components["schemas"]["Reference"][];
            body: string;
            /** Format: int32 */
            target?: number;
            /** Format: date */
            date?: string;
        };
        CommandPublish: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "publish";
            code: string;
            name: string;
            customer: string;
            summary: string;
            /** Format: date */
            launched: string;
        };
        CommandReply: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "reply";
            /** Format: int32 */
            id: number;
            body: string;
        };
        CommandSetRoles: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "roles";
            /** Format: int32 */
            member: number;
            roles: components["schemas"]["Role"][];
            excludedPermissions?: components["schemas"]["Permission"][];
            extraPermissions?: components["schemas"]["Permission"][];
        };
        CommandSubmit: {
            /**
             * @description discriminator enum property added by openapi-typescript
             * @enum {string}
             */
            type: "submit";
            content: string;
            customer?: string;
            background?: string;
            tags?: string;
            /** Format: date */
            occurred?: string;
            material?: components["schemas"]["Material"];
        };
        DailyTotal: {
            /** Format: date */
            date: string;
            /** Format: int32 */
            total: number;
        };
        Decision: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            claimId: number;
            /** Format: int32 */
            actor: number;
            outcome: string;
            body: string;
            evidenceIds: number[];
            /** @description 北京时间 */
            created: string;
        };
        ErrorResponse: {
            message: string;
        };
        EventItem: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            leadId: number;
            /** Format: int32 */
            actor: number;
            kind: string;
            body: string;
            /** @description 北京时间 */
            created: string;
        };
        Evidence: {
            /** Format: int32 */
            claimId: number;
            /** Format: int32 */
            leadId: number;
            customer: string;
            content: string;
            /** @description 北京时间 */
            created: string;
            /** Format: int32 */
            related: null | number;
        };
        FileInfoItem: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            leadId: number;
            name: string;
        };
        Lead: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            area: number;
            /** Format: int32 */
            author: number;
            /** Format: int32 */
            owner: number;
            customer: string;
            content: string;
            background: string;
            tags: string;
            /** Format: date */
            occurred: string;
            /** @description 北京时间 */
            created: string;
            /** @enum {string} */
            status: "待研判" | "核实中" | "待复看" | "已办结";
            /** Format: date */
            reviewOn: null | string;
            /** Format: int32 */
            revision: number;
        };
        Material: {
            name: string;
            /** @description Base64，解码后不超过 2 MB */
            base64: string;
        };
        /** @enum {string} */
        Operation: "close" | "defer" | "reopen" | "assign" | "ask" | "tag";
        /** @enum {string} */
        Permission: "submit" | "review" | "assist" | "publish" | "audit" | "confirm" | "stats" | "admin";
        Project: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            area: number;
            /** Format: int32 */
            publisher: number;
            code: string;
            name: string;
            customer: string;
            summary: string;
            /** Format: date */
            launched: string;
            /** @description 北京时间 */
            created: string;
        };
        Reference: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            revision: number;
        };
        RequestItem: {
            /** Format: int32 */
            id: number;
            /** Format: int32 */
            area: number;
            /** Format: int32 */
            issuer: number;
            /** Format: int32 */
            assignee: number;
            question: string;
            answer: null | string;
            /** Format: date */
            due: string;
            /** @description 北京时间 */
            created: string;
            /** @description 北京时间 */
            replied: null | string;
            ids: number[];
        };
        /** @enum {string} */
        Role: "employee" | "analyst" | "projectOwner" | "contributionReviewer" | "administrator";
        RoleDefinition: {
            role: components["schemas"]["Role"];
            permissions: components["schemas"]["Permission"][];
        };
        Snapshot: {
            /** Format: date */
            today: string;
            me: components["schemas"]["Actor"];
            members: components["schemas"]["Actor"][];
            leads: components["schemas"]["Lead"][];
            events: components["schemas"]["EventItem"][];
            files: components["schemas"]["FileInfoItem"][];
            requests: components["schemas"]["RequestItem"][];
            projects: components["schemas"]["Project"][];
            claims: components["schemas"]["Claim"][];
            evidence: components["schemas"]["Evidence"][];
            decisions: components["schemas"]["Decision"][];
            stats: null | components["schemas"]["Statistics"];
            access: components["schemas"]["AccessCatalog"];
        };
        StageTotal: {
            /** @enum {string} */
            status: "待研判" | "核实中" | "待复看" | "已办结";
            /** Format: int32 */
            total: number;
        };
        Statistics: {
            days: components["schemas"]["DailyTotal"][];
            stages: components["schemas"]["StageTotal"][];
            /** Format: int32 */
            requests: number;
            /** Format: int32 */
            applications: number;
            /** Format: int32 */
            related: number;
            /** Format: int32 */
            recognized: number;
        };
        /** @enum {string} */
        Step: "audit" | "confirm";
        /** @enum {string} */
        Verdict: "return" | "accept" | "reject";
    };
    responses: never;
    parameters: never;
    requestBodies: never;
    headers: never;
    pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
    Instance: {
        parameters: {
            query?: never;
            header: {
                "X-Hub": "demo";
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description No Content */
            204: {
                headers: {
                    "X-Opportunity-Hub"?: string;
                    [name: string]: unknown;
                };
                content?: never;
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content?: never;
            };
        };
    };
    People: {
        parameters: {
            query?: never;
            header: {
                "X-Hub": "demo";
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Actor"][];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    Snapshot: {
        parameters: {
            query?: never;
            header: {
                "X-Hub": "demo";
                "X-Actor": number;
            };
            path?: never;
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["Snapshot"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    Material: {
        parameters: {
            query?: never;
            header: {
                "X-Hub": "demo";
                "X-Actor": number;
            };
            path: {
                id: number;
            };
            cookie?: never;
        };
        requestBody?: never;
        responses: {
            /** @description OK */
            200: {
                headers: {
                    "Content-Disposition"?: string;
                    [name: string]: unknown;
                };
                content: {
                    "application/octet-stream": string;
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
    Action: {
        parameters: {
            query?: never;
            header: {
                "X-Hub": "demo";
                "X-Actor": number;
                "Idempotency-Key": string;
            };
            path?: never;
            cookie?: never;
        };
        requestBody: {
            content: {
                "application/json": components["schemas"]["Command"];
            };
        };
        responses: {
            /** @description OK */
            200: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ActionResult"];
                };
            };
            /** @description Bad Request */
            400: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Unauthorized */
            401: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Forbidden */
            403: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Conflict */
            409: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Payload Too Large */
            413: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
            /** @description Internal Server Error */
            500: {
                headers: {
                    [name: string]: unknown;
                };
                content: {
                    "application/json": components["schemas"]["ErrorResponse"];
                };
            };
        };
    };
}
