'use strict';
const { HttpsError } = require('firebase-functions/v2/https');
const lifecycleRef = (firestore, uid) => firestore.doc(`accountLifecycle/${uid}`);
const verify = (snapshot) => {
  if (snapshot.exists && snapshot.data()?.state !== 'active') {
    throw new HttpsError('failed-precondition', 'ACCOUNT_UNAVAILABLE');
  }
};
const assertActive = async (firestore, uid) => {
  if (typeof uid !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(uid)) {
    throw new HttpsError('unauthenticated', 'LOGIN_REQUIRED');
  }
  verify(await lifecycleRef(firestore, uid).get());
};

// Every write reads the tombstone in the same transaction. Checking only at
// callable entry would allow an already running operation to resurrect data.
const accountFirestore = (raw, uid) => {
  const transaction = (action, options) =>
    raw.runTransaction(async (tx) => {
      verify(await tx.get(lifecycleRef(raw, uid)));
      return action(tx);
    }, options);
  const wrap = (ref) =>
    new Proxy(ref, {
      get(target, name) {
        if (['set', 'update', 'create', 'delete'].includes(name)) {
          return (...args) => transaction((tx) => tx[name](target, ...args));
        }
        if (name === 'doc') return (...args) => wrap(target.doc(...args));
        if (name === 'collection') return (...args) => wrap(target.collection(...args));
        if (name === 'add')
          return async (data) => {
            const created = target.doc();
            await transaction((tx) => tx.create(created, data));
            return wrap(created);
          };
        const value = Reflect.get(target, name, target);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  return new Proxy(raw, {
    get(target, name) {
      if (name === 'runTransaction') return transaction;
      if (name === 'doc' || name === 'collection') return (...args) => wrap(target[name](...args));
      if (name === 'batch')
        return () => {
          const writes = [];
          const batch = {};
          for (const operation of ['set', 'update', 'create', 'delete']) {
            batch[operation] = (...args) => {
              writes.push([operation, args]);
              return batch;
            };
          }
          batch.commit = () =>
            transaction((tx) => {
              for (const [operation, args] of writes) tx[operation](...args);
            });
          return batch;
        };
      const value = Reflect.get(target, name, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
};
const withActiveAccount = (factory) => (dependencies) => async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'LOGIN_REQUIRED');
  const uid = request.auth.uid;
  await assertActive(dependencies.firestore, uid);
  const handler = factory({
    ...dependencies,
    firestore: accountFirestore(dependencies.firestore, uid),
  });
  const result = await handler(request);
  await assertActive(dependencies.firestore, uid);
  return result;
};
module.exports = { lifecycleRef, assertActive, accountFirestore, withActiveAccount };
