export interface User {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
}

export interface NewUser {
  name: string;
  email: string;
  is_admin: boolean;
}
