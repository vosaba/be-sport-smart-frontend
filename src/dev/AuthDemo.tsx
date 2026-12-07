// Development only: /dev/auth?page=signIn|signUp&card=1. The sign-in and create-account pages as a guest with a card
// would see them, before G6-C3 has a guest card to register (the screenshots and the browser test read this).
import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

import { SignInForm } from '../components/account/SignInForm';
import { SignUpForm } from '../components/account/SignUpForm';
import { type GuestCardSummary, registerGuestCardSummary } from '../features/auth/authExtensions';
import { SignPage } from '../pages/SignPage';

const CARD: GuestCardSummary = { name: 'Mia', gender: 'Female', filledBoxes: ['Height', 'Weight', 'Wing span', 'Long jump'] };

export default function AuthDemo() {
  const [params] = useSearchParams();
  const signUp = params.get('page') === 'signUp';
  const withCard = params.get('card') !== '0';
  useEffect(() => {
    return registerGuestCardSummary(withCard ? { subscribe: () => () => undefined, getSnapshot: () => CARD } : null);
  }, [withCard]);
  return signUp ? <SignPage kind="signUp"><SignUpForm /></SignPage> : <SignPage kind="signIn"><SignInForm /></SignPage>;
}
