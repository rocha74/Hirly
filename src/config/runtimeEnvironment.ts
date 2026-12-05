export const DEVELOPMENT_FIREBASE_PROJECT_ID = 'job-swipe-o678qx';
export type EnvironmentName = 'development' | 'staging' | 'production';
type RuntimeInput = {
  appEnvironment?: string;
  firebaseApiKey?: string;
  firebaseAuthDomain?: string;
  firebaseProjectId?: string;
  firebaseStorageBucket?: string;
  firebaseMessagingSenderId?: string;
  firebaseAppId?: string;
};
export const resolveHirlyEnvironmentName = (
  value: string | undefined,
  development: boolean,
): EnvironmentName => {
  const name = value || (development ? 'development' : 'production');
  if (!['development', 'staging', 'production'].includes(name))
    throw new Error('INVALID_HIRLY_ENVIRONMENT');
  return name as EnvironmentName;
};
export const resolveHirlyRuntimeEnvironment = (input: RuntimeInput, development: boolean) => {
  const name = resolveHirlyEnvironmentName(input.appEnvironment, development);
  const values = [
    input.firebaseApiKey,
    input.firebaseAuthDomain,
    input.firebaseProjectId,
    input.firebaseStorageBucket,
    input.firebaseMessagingSenderId,
    input.firebaseAppId,
  ];
  if (name !== 'development' && !values.some(Boolean))
    throw new Error('FIREBASE_PUBLIC_CONFIG_REQUIRED');
  if (values.some(Boolean) && !values.every((value) => value?.trim()))
    throw new Error('INCOMPLETE_FIREBASE_PUBLIC_CONFIG');
  if (name !== 'development' && input.firebaseProjectId === DEVELOPMENT_FIREBASE_PROJECT_ID)
    throw new Error('NON_DEVELOPMENT_BUILD_USES_DEVELOPMENT_FIREBASE');
  return {
    name,
    appScheme: name === 'production' ? 'hirly' : name === 'staging' ? 'hirly-staging' : 'hirly-dev',
    firebase: {
      apiKey: input.firebaseApiKey || '',
      authDomain: input.firebaseAuthDomain || '',
      projectId: input.firebaseProjectId || DEVELOPMENT_FIREBASE_PROJECT_ID,
      storageBucket: input.firebaseStorageBucket || '',
      messagingSenderId: input.firebaseMessagingSenderId || '',
      appId: input.firebaseAppId || '',
    },
  };
};
