// The consent text version a new athlete is saved with (01-base B2: CreateAthlete refuses without one; the athlete
// keeps ConsentGivenAt and ConsentVersion). "placeholder" until the real Terms and Privacy text land (G6); then this
// one constant changes, and every athlete added later records the new version.
export const CONSENT_VERSION = 'placeholder';
