variable "endpoint_url" {
  description = "Endpoint URL for local Floci S3."
  type        = string
  default     = "http://localhost:4566"

  validation {
    condition     = can(regex("^https?://", var.endpoint_url))
    error_message = "endpoint_url must be an HTTP or HTTPS URL."
  }
}

variable "aws_region" {
  description = "AWS region used by the provider for local S3 operations."
  type        = string
  default     = "us-east-1"
}

variable "access_key" {
  description = "Dummy access key for the local Floci endpoint only."
  type        = string
  default     = "test"
  sensitive   = true
}

variable "secret_key" {
  description = "Dummy secret key for the local Floci endpoint only."
  type        = string
  default     = "test"
  sensitive   = true
}

variable "bucket_name" {
  description = "Name of the local artifact bucket."
  type        = string
  default     = "secure-pipeline-artifacts"

  validation {
    condition     = length(var.bucket_name) >= 3 && length(var.bucket_name) <= 63 && can(regex("^[a-z0-9][a-z0-9.-]*[a-z0-9]$", var.bucket_name))
    error_message = "bucket_name must be a valid 3-63 character lowercase S3 bucket name."
  }
}