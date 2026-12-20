// Only deliberately public errors may cross the API boundary.
export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
