/** an {@link Error} with a `status` code */
export class ApiError extends Error {
    status: number;

    constructor(message: string, status: number, options?: ErrorOptions) {
        super(message, options);
        this.status = status;
    }
}

export function handleApiErrors(response: Response) {
    if (!response.ok) {
        throw new ApiError(`HTTP ${response.status} ${response.statusText}`, response.status);
    }
    return response;
}
