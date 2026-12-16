import ApiWithAuth from './api/ApiWithAuth';
import { resultOf } from '@/common/api-error';
import Result from '@/common/Result';
import type { ICreateUser, IUser } from '@/types/user';

class UsersService {
  async getUsers(): Promise<Result<IUser[]>> {
    const result = await resultOf(ApiWithAuth.get<{ results: IUser[] }>('/users'));
    return new Result(result.success, result.data?.results ?? [], result.errors, result.status);
  }

  createUser(user: ICreateUser): Promise<Result<IUser>> {
    return resultOf(ApiWithAuth.post<IUser>('/users', user));
  }

  deleteUser(id: string): Promise<Result<null>> {
    return resultOf(ApiWithAuth.delete<null>(`/users/${id}`));
  }
}

export default new UsersService();
