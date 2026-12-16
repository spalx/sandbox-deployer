import ApiWithAuth from './api/ApiWithAuth';
import { resultOf } from '@/common/api-error';
import Result from '@/common/Result';
import type { ICapacity } from '@/types/capacity';
import type { IBranches, ICreateSandbox, IDataSet, IDeploymentLog, IDeploySandbox, ISandbox } from '@/types/sandbox';

class SandboxesService {
  async getSandboxes(): Promise<Result<ISandbox[]>> {
    const result = await resultOf(ApiWithAuth.get<{ results: ISandbox[] }>('/sandboxes'));
    return new Result(result.success, result.data?.results ?? [], result.errors, result.status);
  }

  getSandbox(id: string): Promise<Result<ISandbox>> {
    return resultOf(ApiWithAuth.get<ISandbox>(`/sandboxes/${encodeURIComponent(id)}`));
  }

  createSandbox(sandbox: ICreateSandbox): Promise<Result<ISandbox>> {
    return resultOf(ApiWithAuth.post<ISandbox>('/sandboxes', sandbox));
  }

  updateSandbox(id: string, isPublic: boolean): Promise<Result<ISandbox>> {
    return resultOf(ApiWithAuth.put<ISandbox>(`/sandboxes/${id}`, { is_public: isPublic }));
  }

  deploySandbox(id: string, deployment: IDeploySandbox = {}): Promise<Result<ISandbox>> {
    return resultOf(ApiWithAuth.post<ISandbox>(`/sandboxes/${id}/deployments`, deployment));
  }

  destroySandbox(id: string): Promise<Result<ISandbox>> {
    return resultOf(ApiWithAuth.delete<ISandbox>(`/sandboxes/${id}`));
  }

  getLog(id: string, after?: number): Promise<Result<IDeploymentLog>> {
    return resultOf(ApiWithAuth.get<IDeploymentLog>(`/sandboxes/${id}/log`, { params: { after } }));
  }

  createTicket(id: string): Promise<Result<{ url: string }>> {
    return resultOf(ApiWithAuth.post<{ url: string }>(`/sandboxes/${id}/tickets`));
  }

  getBranches(): Promise<Result<IBranches>> {
    return resultOf(ApiWithAuth.get<IBranches>('/branches'));
  }

  async getDataSets(): Promise<Result<IDataSet[]>> {
    const result = await resultOf(ApiWithAuth.get<{ data_sets: IDataSet[] }>('/data-sets'));
    return new Result(result.success, result.data?.data_sets ?? [], result.errors, result.status);
  }

  getCapacity(): Promise<Result<ICapacity>> {
    return resultOf(ApiWithAuth.get<ICapacity>('/capacity'));
  }
}

export default new SandboxesService();
