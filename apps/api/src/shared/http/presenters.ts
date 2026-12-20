import type { User, WorkerProfile } from '../../modules/users/domain/user.js';

/**
 * Output shapes. Internal fields (auth subject, phone hash, exact worker location for others)
 * never leave the API except through these functions.
 */
export const presentMe = (user: User) => ({
  id: user.id,
  phone: user.phoneE164,
  email: user.email,
  displayName: user.displayName,
  photoUrl: user.photoUrl,
  language: user.language,
  area: user.area,
  home:
    user.homeLat !== null && user.homeLng !== null
      ? { lat: user.homeLat, lng: user.homeLng }
      : null,
  roles: user.roles,
  status: user.status,
  birthYear: user.birthYear,
  adultConfirmed: user.adultDeclaredAt !== null,
  emergencyContactName: user.emergencyContactName,
  hasEmergencyContact: user.emergencyContactEnc !== null,
  createdAt: user.createdAt,
});

export const presentWorkerProfile = (profile: WorkerProfile) => ({
  headline: profile.headline,
  bio: profile.bio,
  skills: profile.skills,
  radiusKm: profile.radiusKm,
  isAvailable: profile.isAvailable,
  location:
    profile.lat !== null && profile.lng !== null ? { lat: profile.lat, lng: profile.lng } : null,
  upiVpa: profile.upiVpa,
  yearsExperience: profile.yearsExperience,
  updatedAt: profile.updatedAt,
});

export const presentPublicUser = (user: User) => ({
  id: user.id,
  displayName: user.displayName,
  photoUrl: user.photoUrl,
  area: user.area,
});
