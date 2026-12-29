import Head from 'next/head'
import Link from 'next/link'

export default function Privacy(){
  return <>
    <Head><title>Chat privacy</title></Head>
    <main className="wrap privacy">
      <h1>Chat privacy</h1>
      <p>Messages go through the site owner’s Telegram account. The owner and the bot can read them. Everyone uses the same conversation, so earlier messages can affect replies and other visitors may see information you share.</p>
      <p>Photos and captions also go to the shared Telegram chat. The website removes the original filename and EXIF metadata before forwarding a photo. The picture itself may still contain personal details.</p>
      <p>Keep personal details, passwords and payment information out of chat. Refreshing clears the messages on this screen. Telegram and the bot may keep them.</p>
      <Link className="textlink" href="/chat">Back to chat</Link>
    </main>
  </>
}
