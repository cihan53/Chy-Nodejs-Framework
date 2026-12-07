/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

import {
    AccessControl,
    BadRequestHttpException,
    controller,
    CWebController,
    del,
    get,
    JwtHttpBearerAuth,
    Middleware,
    NotFoundHttpException,
    post,
    put,
    Request,
    Response
} from "../../src";
import { PostStore } from "../Models/PostStore";

@controller("/api/posts")
@controller("/api/v2/posts")
export class PostController extends CWebController {

    public behaviors(): any[] {
        return [
            {
                authenticator: {
                    class: JwtHttpBearerAuth,
                    except: ["list", "view"]
                },
                access: {
                    class: AccessControl,
                    rules: [
                        {
                            allow: true,
                            actions: ["list", "view"],
                            roles: ["?", "@"]
                        },
                        {
                            allow: true,
                            actions: ["create"],
                            permissions: ["createPost"],
                            verbs: ["POST"]
                        },
                        {
                            allow: true,
                            actions: ["update"],
                            permissions: ["updatePost"],
                            verbs: ["PUT"],
                            // Passes post object to AuthorRule ('isAuthor') dynamically
                            roleParams: (_rule: any, req: Request) => {
                                const post = PostStore.findById(Number(req.params.id));
                                return { post, authorId: post?.authorId };
                            }
                        },
                        {
                            allow: true,
                            actions: ["remove"],
                            permissions: ["deletePost"],
                            verbs: ["DELETE"]
                        }
                    ]
                }
            }
        ];
    }

    @get("/")
    @Middleware([
        (_req: Request, res: Response, next: any) => {
            res.setHeader("X-Chyz-Pipeline", "ExpressAdapter");
            next();
        }
    ])
    public async list(_req: Request, _res: Response) {
        return {
            success: true,
            data: PostStore.findAll()
        };
    }

    @get("/:id")
    public async view(req: Request, _res: Response) {
        const item = PostStore.findById(Number(req.params.id));
        if (!item) {
            throw new NotFoundHttpException(`Post #${req.params.id} not found.`);
        }
        return {
            success: true,
            data: item
        };
    }

    @post("/")
    public async create(req: Request, res: Response) {
        const { title, content } = req.body || {};
        if (!title || !content) {
            throw new BadRequestHttpException("Both 'title' and 'content' are required.");
        }

        const identity = (req as any).identity;
        const created = PostStore.create({
            title,
            content,
            authorId: identity.getId(),
            authorName: identity.username
        });

        return res.status(201).json({
            success: true,
            data: created
        });
    }

    @put("/:id")
    public async update(req: Request, _res: Response) {
        const id = Number(req.params.id);
        const existing = PostStore.findById(id);
        if (!existing) {
            throw new NotFoundHttpException(`Post #${id} not found.`);
        }

        const updated = PostStore.update(id, {
            title: req.body?.title,
            content: req.body?.content
        });

        return {
            success: true,
            message: "Post updated successfully.",
            data: updated
        };
    }

    @del("/:id")
    public async remove(req: Request, _res: Response) {
        const id = Number(req.params.id);
        const deleted = PostStore.delete(id);
        if (!deleted) {
            throw new NotFoundHttpException(`Post #${id} not found.`);
        }
        return {
            success: true,
            message: `Post #${id} deleted.`
        };
    }
}

export default PostController;
