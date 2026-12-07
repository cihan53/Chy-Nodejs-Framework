/*
 * Copyright (c) 2021-2026. Chy Bilgisayar Bilisim
 * Author: Cihan Ozturk
 * E-mail: cihan@chy.com.tr
 * Github:https://github.com/cihan53/
 */

export interface PostItem {
    id: number;
    title: string;
    content: string;
    authorId: number;
    authorName: string;
    updatedAt: string;
}

class PostRepository {
    private posts: PostItem[] = [];
    private nextId = 1;

    constructor() {
        this.reset();
    }

    public reset(): void {
        this.posts = [
            {
                id: 1,
                title: "Yii RBAC Mimarisi ve Node.js Chyz Uyarlaması",
                content: "Hiyerarşik Roller, İzinler ve AuthorRule kullanımı.",
                authorId: 2,
                authorName: "ali",
                updatedAt: new Date().toISOString()
            },
            {
                id: 2,
                title: "Express ve Fastify Adapter Katmanı",
                content: "Üst katman HTTP soyutlaması ile yüksek performans.",
                authorId: 3,
                authorName: "veli",
                updatedAt: new Date().toISOString()
            }
        ];
        this.nextId = 3;
    }

    public findAll(): PostItem[] {
        return [...this.posts];
    }

    public findById(id: number): PostItem | null {
        return this.posts.find(p => p.id === Number(id)) ?? null;
    }

    public create(data: { title: string; content: string; authorId: number; authorName: string }): PostItem {
        const post: PostItem = {
            id: this.nextId++,
            title: data.title,
            content: data.content,
            authorId: data.authorId,
            authorName: data.authorName,
            updatedAt: new Date().toISOString()
        };
        this.posts.push(post);
        return post;
    }

    public update(id: number, data: Partial<Pick<PostItem, "title" | "content">>): PostItem | null {
        const post = this.findById(id);
        if (!post) return null;
        if (data.title !== undefined) post.title = data.title;
        if (data.content !== undefined) post.content = data.content;
        post.updatedAt = new Date().toISOString();
        return post;
    }

    public delete(id: number): boolean {
        const idx = this.posts.findIndex(p => p.id === Number(id));
        if (idx === -1) return false;
        this.posts.splice(idx, 1);
        return true;
    }
}

export const PostStore = new PostRepository();
