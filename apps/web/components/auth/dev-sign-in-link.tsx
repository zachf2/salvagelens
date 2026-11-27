'use client';

export function DevSignInLink() {
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }

  return (
    <form action="/dev/sign-in" method="post">
      <button type="submit" className="dev-sign-in">
        Dev sign in
      </button>
    </form>
  );
}
