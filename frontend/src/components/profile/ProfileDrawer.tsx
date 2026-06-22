import { useState, useRef, useEffect } from 'react';
import { X, Camera, Check, Trash2, ChevronDown } from 'lucide-react';
import { userApi } from '../../api/user';
import { useAuthStore } from '../../store/authStore';
import type { PrivacySettings } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
}

type VisibilityThree = 'everyone' | 'contacts' | 'nobody';
type VisibilityTwo = 'everyone' | 'contacts';

const V3_OPTIONS: VisibilityThree[] = ['everyone', 'contacts', 'nobody'];
const V2_OPTIONS: VisibilityTwo[] = ['everyone', 'contacts'];

function VisibilitySelect<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: T[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="appearance-none w-full bg-[#f0f2f5] border border-[#e9edef] rounded-lg px-3 py-2 text-sm text-[#111b21] outline-none pr-8 cursor-pointer"
      >
        {options.map((o) => (
          <option key={o} value={o}>{o.charAt(0).toUpperCase() + o.slice(1)}</option>
        ))}
      </select>
      <ChevronDown size={14} className="absolute right-2 top-1/2 -translate-y-1/2 text-[#667781] pointer-events-none" />
    </div>
  );
}

export default function ProfileDrawer({ open, onClose }: Props) {
  const { user, setUser } = useAuthStore();

  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl ?? null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings>(
    user?.privacySettings ?? {
      lastSeen: 'everyone',
      profilePhoto: 'everyone',
      about: 'everyone',
      readReceipts: true,
      groupAddPermission: 'everyone',
    }
  );
  const [saving, setSaving] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [nameError, setNameError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  // Sync if user changes in store
  useEffect(() => {
    if (user) {
      setName(user.name ?? '');
      setBio(user.bio ?? '');
      setAvatarPreview(user.avatarUrl ?? null);
      if (user.privacySettings) setPrivacy(user.privacySettings);
    }
  }, [user]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleDeleteAvatar = async () => {
    await userApi.deleteAvatar();
    setAvatarPreview(null);
    setAvatarFile(null);
    if (user) setUser({ ...user, avatarUrl: null });
  };

  const handleSaveProfile = async () => {
    if (name.trim().length < 2) { setNameError('Min 2 characters'); return; }
    setSaving(true);
    setNameError('');
    try {
      if (avatarFile) {
        const { data: avatarRes } = await userApi.uploadAvatar(avatarFile);
        setAvatarPreview(avatarRes.data.avatarUrl);
        setAvatarFile(null);
      }
      const { data: res } = await userApi.updateProfile({
        name: name.trim(),
        bio: bio.trim() || undefined,
      });
      setUser(res.data);
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacy = async () => {
    setSavingPrivacy(true);
    try {
      const { data: res } = await userApi.updatePrivacy(privacy);
      setUser(res.data);
    } finally {
      setSavingPrivacy(false);
    }
  };

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-black/20 z-40 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Drawer */}
      <div
        className={`fixed top-0 left-0 h-full w-[380px] bg-white shadow-xl z-50 flex flex-col transition-transform duration-300 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header */}
        <div className="flex items-center gap-4 px-4 py-5 bg-[#008069] text-white">
          <button onClick={onClose} className="p-1 hover:bg-white/10 rounded-full">
            <X size={20} />
          </button>
          <h2 className="text-base font-medium">Profile</h2>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Avatar section */}
          <div className="flex flex-col items-center py-8 bg-white border-b border-[#e9edef]">
            <div
              className="relative w-32 h-32 rounded-full cursor-pointer group mb-2"
              onClick={() => fileRef.current?.click()}
            >
              {avatarPreview ? (
                <img src={avatarPreview} alt="avatar" className="w-full h-full rounded-full object-cover" />
              ) : (
                <div className="w-full h-full rounded-full bg-[#dfe5e7] flex items-center justify-center text-[#667781] text-5xl font-medium">
                  {name[0]?.toUpperCase() || user?.phoneNumber?.[3]}
                </div>
              )}
              <div className="absolute inset-0 rounded-full bg-black/30 flex flex-col items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera size={22} className="text-white" />
                <span className="text-white text-xs font-medium">Change</span>
              </div>
            </div>
            <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarChange} />
            {avatarPreview && (
              <button
                onClick={handleDeleteAvatar}
                className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 mt-1"
              >
                <Trash2 size={12} /> Remove photo
              </button>
            )}
          </div>

          {/* Name & Bio */}
          <div className="px-5 py-5 border-b border-[#e9edef]">
            <p className="text-xs font-medium text-[#008069] mb-3 uppercase tracking-wide">Your name and bio</p>

            <div className="mb-4">
              <label className="text-xs text-[#667781] mb-1 block">Name</label>
              <input
                type="text"
                value={name}
                maxLength={25}
                onChange={(e) => { setName(e.target.value); setNameError(''); }}
                className="w-full border-b border-[#e9edef] focus:border-[#25d366] py-2 text-sm text-[#111b21] outline-none transition-colors"
              />
              <div className="flex justify-between mt-1">
                {nameError ? <p className="text-red-500 text-xs">{nameError}</p> : <span />}
                <span className="text-xs text-[#667781]">{name.length}/25</span>
              </div>
            </div>

            <div className="mb-4">
              <label className="text-xs text-[#667781] mb-1 block">Bio</label>
              <textarea
                value={bio}
                maxLength={139}
                rows={2}
                onChange={(e) => setBio(e.target.value)}
                className="w-full border-b border-[#e9edef] focus:border-[#25d366] py-2 text-sm text-[#111b21] outline-none resize-none transition-colors"
              />
              <p className="text-right text-xs text-[#667781]">{bio.length}/139</p>
            </div>

            <button
              onClick={handleSaveProfile}
              disabled={saving}
              className="flex items-center gap-2 px-4 py-2 bg-[#25d366] hover:bg-[#20bc5a] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <Check size={15} />
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>

          {/* Privacy settings */}
          <div className="px-5 py-5">
            <p className="text-xs font-medium text-[#008069] mb-4 uppercase tracking-wide">Privacy</p>

            <div className="space-y-4">
              <div>
                <label className="text-sm text-[#111b21] mb-1.5 block">Last seen</label>
                <VisibilitySelect
                  value={privacy?.lastSeen}
                  options={V3_OPTIONS}
                  onChange={(v) => setPrivacy((p) => ({ ...p, lastSeen: v }))}
                />
              </div>

              <div>
                <label className="text-sm text-[#111b21] mb-1.5 block">Profile photo</label>
                <VisibilitySelect
                  value={privacy?.profilePhoto}
                  options={V3_OPTIONS}
                  onChange={(v) => setPrivacy((p) => ({ ...p, profilePhoto: v }))}
                />
              </div>

              <div>
                <label className="text-sm text-[#111b21] mb-1.5 block">Bio</label>
                <VisibilitySelect
                  value={privacy.about}
                  options={V3_OPTIONS}
                  onChange={(v) => setPrivacy((p) => ({ ...p, about: v }))}
                />
              </div>

              <div className="flex items-center justify-between py-1">
                <div>
                  <p className="text-sm text-[#111b21]">Read receipts</p>
                  <p className="text-xs text-[#667781]">Show blue ticks when messages are read</p>
                </div>
                <button
                  onClick={() => setPrivacy((p) => ({ ...p, readReceipts: !p.readReceipts }))}
                  className={`w-11 h-6 rounded-full transition-colors relative ${privacy.readReceipts ? 'bg-[#25d366]' : 'bg-[#ccc]'}`}
                >
                  <span
                    className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${privacy.readReceipts ? 'translate-x-5' : 'translate-x-0.5'}`}
                  />
                </button>
              </div>

              <div>
                <label className="text-sm text-[#111b21] mb-1.5 block">Who can add me to groups</label>
                <VisibilitySelect
                  value={privacy.groupAddPermission}
                  options={V2_OPTIONS}
                  onChange={(v) => setPrivacy((p) => ({ ...p, groupAddPermission: v }))}
                />
              </div>
            </div>

            <button
              onClick={handleSavePrivacy}
              disabled={savingPrivacy}
              className="mt-5 flex items-center gap-2 px-4 py-2 bg-[#25d366] hover:bg-[#20bc5a] disabled:opacity-50 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <Check size={15} />
              {savingPrivacy ? 'Saving…' : 'Save privacy'}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
