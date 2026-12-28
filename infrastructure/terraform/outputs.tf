output "artifact_bucket_name" {
  description = "Name of the provisioned local artifact bucket."
  value       = aws_s3_bucket.artifacts.id
}

output "artifact_bucket_arn" {
  description = "ARN assigned to the local artifact bucket."
  value       = aws_s3_bucket.artifacts.arn
}