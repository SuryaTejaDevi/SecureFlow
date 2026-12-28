resource "aws_s3_bucket" "insecure" {
  bucket = "intentionally-insecure-fixture"
  acl    = "public-read"
}
