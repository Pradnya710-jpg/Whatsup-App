import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Users, Settings, Search, LogOut } from 'lucide-react';
import { chatApi } from '../../api/chat';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import ChatList from './ChatList';
import ProfileDrawer from '../profile/ProfileDrawer';
import ContactsModal from '../contacts/ContactsModal';
import CreateGroupModal from '../chat/CreateGroupModal';

export default function Sidebar() {
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const { setChats, setActiveChat, chats } = useChatStore();
  const { user, logout } = useAuthStore();

  useQuery({
    queryKey: ['chats'],
    queryFn: async () => {
      const res = await chatApi.getChats();
      const list = res.data.data;
      setChats(list);
      return list;
    },
  });

  const filtered = chats.filter((c) => {
    const name =
      c.name ??
      c.participants.find((p) => p.userId !== user?.id)?.name ??
      '';
    return name.toLowerCase().includes(searchQuery.toLowerCase());
  });

  return (
    <>
      <ProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
      <ContactsModal
        open={contactsOpen}
        onClose={() => setContactsOpen(false)}
        onChatOpen={(chatId) => {
          setContactsOpen(false);
          setActiveChat(chatId);
        }}
      />
      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onGroupCreated={(chatId) => {
          setActiveChat(chatId);
        }}
      />

      <div className="w-[380px] flex-shrink-0 border-r border-[#e9edef] bg-white flex flex-col h-full">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#f0f2f5]">
          <button
            onClick={() => setProfileOpen(true)}
            className="w-10 h-10 rounded-full bg-[#dfe5e7] overflow-hidden flex-shrink-0 hover:ring-2 hover:ring-[#25d366] transition-all"
            title="Edit profile"
          >
            {user?.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.name ?? ''} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#667781] font-medium">
                {user?.name?.[0]?.toUpperCase() ?? '?'}
              </div>
            )}
          </button>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setContactsOpen(true)}
              className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f] transition-colors"
              title="Contacts"
            >
              <Users size={20} />
            </button>
            <button
              onClick={() => setCreateGroupOpen(true)}
              className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f] transition-colors"
              title="New group"
            >
              <MessageSquare size={20} />
            </button>
            <button
              onClick={() => setProfileOpen(true)}
              className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f] transition-colors"
              title="Settings"
            >
              <Settings size={20} />
            </button>
            <button
              onClick={logout}
              className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f] transition-colors"
              title="Logout"
            >
              <LogOut size={20} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="px-3 py-2 bg-white border-b border-[#e9edef]">
          <div className="flex items-center gap-2 bg-[#f0f2f5] rounded-full px-4 py-2">
            <Search size={16} className="text-[#54656f]" />
            <input
              type="text"
              placeholder="Search or start new chat"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="flex-1 bg-transparent text-sm text-[#111b21] outline-none placeholder:text-[#667781]"
            />
          </div>
        </div>

        {/* Chat list */}
        <ChatList chats={filtered} onSelect={setActiveChat} />
      </div>
    </>
  );
}
