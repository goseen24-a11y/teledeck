import {handleChat} from '../../../lib/chat-handler.mjs'
import {readPhoto} from '../../../lib/photo.mjs'

export const config={api:{bodyParser:false}}
export default function photo(req,res){
  return handleChat(req,res,readPhoto)
}
