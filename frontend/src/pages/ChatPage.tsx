import { useChatStore } from '../store/chatStore';
import Sidebar from '../components/sidebar/Sidebar';
import ChatWindow from '../components/chat/ChatWindow';
import EmptyState from '../components/chat/EmptyState';

export default function ChatPage() {
  const activeChatId = useChatStore((s) => s.activeChatId);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#f0f2f5]">
      {/* Sidebar — hidden on mobile when chat is open */}
      <div className={`${activeChatId ? 'hidden md:flex' : 'flex'} h-full`}>
        <Sidebar />
      </div>

      {/* Main area */}
      <div className={`${!activeChatId ? 'hidden md:flex' : 'flex'} flex-1 h-full`}>
        {activeChatId ? <ChatWindow chatId={activeChatId} /> : <EmptyState />}
      </div>
    </div>
  );
}
