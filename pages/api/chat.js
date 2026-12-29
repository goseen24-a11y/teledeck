import {handleChat} from '../../lib/chat-handler.mjs'

export const config={api:{bodyParser:{sizeLimit:'8kb'}}}
export default function chat(req,res){
  return handleChat(req,res)
}
