import type { FastifyInstance } from "fastify";
import type { Sql } from "postgres";
import { getAuthenticatedUser } from "./auth.js";

const COOKIE_NAME = "velora_session";
type PostRow = { id:string; body:string; created_at:Date; display_name:string };
function toPost(row:PostRow){return {id:row.id,body:row.body,createdAt:row.created_at.toISOString(),author:{displayName:row.display_name}};}

export async function registerCommunityRoutes(app:FastifyInstance,db:Sql){
  app.get("/api/v1/community/posts",async(_request,reply)=>{
    try{
      const rows=await db.unsafe(
        "SELECT p.id,p.body,p.created_at,u.display_name FROM community_posts p JOIN users u ON u.id=p.author_id ORDER BY p.created_at DESC LIMIT 50"
      ) as PostRow[];
      return {posts:rows.map(toPost)};
    }catch(error){
      app.log.error({err:error},"Could not load community feed");
      return reply.code(503).send({error:"community_unavailable",message:"The community feed is not available yet."});
    }
  });

  app.post<{Body:{body:string}}>("/api/v1/community/posts",{
    config:{rateLimit:{max:5,timeWindow:"1 minute"}},
    schema:{body:{type:"object",additionalProperties:false,required:["body"],properties:{body:{type:"string",minLength:1,maxLength:1200}}}},
  },async(request,reply)=>{
    const user=await getAuthenticatedUser(db,request.cookies[COOKIE_NAME]);
    if(!user)return reply.code(401).send({error:"not_authenticated",message:"Sign in to publish in the community."});
    const body=request.body.body.trim();
    if(!body)return reply.code(400).send({error:"empty_post"});
    const rows=await db.unsafe(
      "INSERT INTO community_posts(author_id,body) VALUES($1,$2) RETURNING id,body,created_at",
      [user.id,body],
    ) as {id:string;body:string;created_at:Date}[];
    return reply.code(201).send({post:{id:rows[0].id,body:rows[0].body,createdAt:rows[0].created_at.toISOString(),author:{displayName:user.display_name}}});
  });
}
