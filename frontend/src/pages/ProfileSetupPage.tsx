import { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ArrowRight } from 'lucide-react';
import { userApi } from '../api/user';
import { useAuthStore } from '../store/authStore';

export default function ProfileSetupPage() {
  const { user, setUser } = useAuthStore();
  const navigate = useNavigate();

  const [name, setName] = useState(user?.name ?? '');
  const [bio, setBio] = useState(user?.bio ?? '');
  const [avatarPreview, setAvatarPreview] = useState<string | null>(user?.avatarUrl ?? null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    if (name.trim().length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (avatarFile) {
        await userApi.uploadAvatar(avatarFile);
      }
      const { data: res } = await userApi.updateProfile({
        name: name.trim(),
        bio: bio.trim() || undefined,
      });
      setUser(res.data);
      navigate('/');
    } catch {
      setError('Failed to save profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f0f2f5] flex items-center justify-center">
      <div className="bg-white rounded-2xl shadow-lg p-10 w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-[#25d366] rounded-full flex items-center justify-center mb-4">
            <svg viewBox="0 0 24 24" className="w-9 h-9 fill-white">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
            </svg>
          </div>
          <h1 className="text-xl font-semibold text-[#111b21]">Set up your profile</h1>
          <p className="text-sm text-[#667781] mt-1">Add your name and a profile photo</p>
        </div>

        {/* Avatar picker */}
        <div className="flex justify-center mb-6">
          <div
            className="relative w-24 h-24 rounded-full cursor-pointer group"
            onClick={() => fileRef.current?.click()}
          >
            {avatarPreview ? (
              <img src={avatarPreview} alt="avatar" className="w-full h-full rounded-full object-cover" />
            ) : (
              <div className="w-full h-full rounded-full bg-[#dfe5e7] flex items-center justify-center text-[#667781] text-3xl font-medium">
                {name[0]?.toUpperCase() || '?'}
              </div>
            )}
            <div className="absolute inset-0 rounded-full bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <Camera size={24} className="text-white" />
            </div>
          </div>
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={handleAvatarChange} />
        </div>

        {/* Name */}
        <div className="mb-4">
          <input
            type="text"
            placeholder="Your name (required)"
            value={name}
            maxLength={25}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-4 py-3 border border-[#e9edef] focus:border-[#25d366] rounded-lg text-sm text-[#111b21] outline-none transition-colors"
          />
          <p className="text-right text-xs text-[#667781] mt-1">{name.length}/25</p>
        </div>

        {/* Bio */}
        <div className="mb-6">
          <textarea
            placeholder="Bio (optional)"
            value={bio}
            maxLength={139}
            rows={2}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-4 py-3 border border-[#e9edef] focus:border-[#25d366] rounded-lg text-sm text-[#111b21] outline-none resize-none transition-colors"
          />
          <p className="text-right text-xs text-[#667781] mt-1">{bio.length}/139</p>
        </div>

        {error && <p className="text-red-500 text-xs mb-3">{error}</p>}

        <button
          onClick={handleSave}
          disabled={saving || name.trim().length < 2}
          className="w-full py-3 bg-[#25d366] hover:bg-[#20bc5a] disabled:opacity-50 text-white font-medium rounded-lg transition-colors text-sm flex items-center justify-center gap-2"
        >
          {saving ? 'Saving…' : (<>Continue <ArrowRight size={16} /></>)}
        </button>
      </div>
    </div>
  );
}
