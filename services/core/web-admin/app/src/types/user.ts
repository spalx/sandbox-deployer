export interface IUser {
  id: string;
  name: string;
  email: string;
  is_admin: boolean;
}

export type ICreateUser = Omit<IUser, 'id'>;
