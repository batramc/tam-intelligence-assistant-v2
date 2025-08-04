#!/bin/bash

# TAM Intelligence Assistant v2 - Deployment Script
# This script deploys the TAM Intelligence Assistant v2 to AWS

set -e

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
INFRASTRUCTURE_DIR="${PROJECT_ROOT}/infrastructure"
SRC_DIR="${PROJECT_ROOT}/src"

# Default values
ENVIRONMENT="dev"
AWS_ACCOUNT="730623626642"
AWS_REGION="us-east-1"
SKIP_BOOTSTRAP="false"
SKIP_BUILD="false"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show usage
usage() {
    echo "Usage: $0 [OPTIONS]"
    echo ""
    echo "Options:"
    echo "  -e, --environment ENVIRONMENT    Deployment environment (dev|prod) [default: dev]"
    echo "  -a, --account AWS_ACCOUNT        AWS account ID [default: 730623626642]"
    echo "  -r, --region AWS_REGION          AWS region [default: us-east-1]"
    echo "  --skip-bootstrap                 Skip CDK bootstrap"
    echo "  --skip-build                     Skip build step"
    echo "  -h, --help                       Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 -e dev                        Deploy to dev environment"
    echo "  $0 -e prod -a 123456789012       Deploy to prod environment in specific account"
    echo "  $0 --skip-bootstrap              Deploy without running bootstrap"
}

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -e|--environment)
            ENVIRONMENT="$2"
            shift 2
            ;;
        -a|--account)
            AWS_ACCOUNT="$2"
            shift 2
            ;;
        -r|--region)
            AWS_REGION="$2"
            shift 2
            ;;
        --skip-bootstrap)
            SKIP_BOOTSTRAP="true"
            shift
            ;;
        --skip-build)
            SKIP_BUILD="true"
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            print_error "Unknown option: $1"
            usage
            exit 1
            ;;
    esac
done

# Validate environment
if [[ ! "$ENVIRONMENT" =~ ^(dev|prod)$ ]]; then
    print_error "Environment must be 'dev' or 'prod'"
    exit 1
fi

print_status "Starting deployment of TAM Intelligence Assistant v2"
print_status "Environment: $ENVIRONMENT"
print_status "AWS Account: $AWS_ACCOUNT"
print_status "AWS Region: $AWS_REGION"

# Check prerequisites
print_status "Checking prerequisites..."

# Check if AWS CLI is installed and configured
if ! command -v aws &> /dev/null; then
    print_error "AWS CLI is not installed"
    exit 1
fi

# Check if CDK is installed
if ! command -v cdk &> /dev/null; then
    print_error "AWS CDK is not installed. Install with: npm install -g aws-cdk"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed"
    exit 1
fi

# Verify Node.js version (require >= 18)
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [[ $NODE_VERSION -lt 18 ]]; then
    print_error "Node.js version 18 or higher is required (found: $(node -v))"
    exit 1
fi

# Check AWS credentials
if ! aws sts get-caller-identity &> /dev/null; then
    print_error "AWS credentials not configured or invalid"
    print_error "Please run 'aws configure' or set AWS credentials"
    exit 1
fi

# Verify we're in the correct AWS account
CURRENT_ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
if [[ "$CURRENT_ACCOUNT" != "$AWS_ACCOUNT" ]]; then
    print_error "Current AWS account ($CURRENT_ACCOUNT) doesn't match expected account ($AWS_ACCOUNT)"
    exit 1
fi

print_success "Prerequisites check passed"

# Build application (if not skipped)
if [[ "$SKIP_BUILD" != "true" ]]; then
    print_status "Installing dependencies..."
    
    # Install main project dependencies
    cd "$PROJECT_ROOT"
    if [[ -f "package.json" ]]; then
        npm install
    fi
    
    # Install infrastructure dependencies
    cd "$INFRASTRUCTURE_DIR"
    npm install
else
    print_warning "Skipping build step"
fi

# Bootstrap CDK (if not skipped)
if [[ "$SKIP_BOOTSTRAP" != "true" ]]; then
    print_status "Bootstrapping CDK..."
    cd "$INFRASTRUCTURE_DIR"
    cdk bootstrap aws://$AWS_ACCOUNT/$AWS_REGION
else
    print_warning "Skipping CDK bootstrap"
fi

# Deploy infrastructure
print_status "Deploying CDK stack..."
cd "$INFRASTRUCTURE_DIR"

# Set CDK context
export CDK_CONTEXT_account="$AWS_ACCOUNT"
export CDK_CONTEXT_region="$AWS_REGION"
export CDK_CONTEXT_environment="$ENVIRONMENT"

# Deploy with context
cdk deploy \
    --context account="$AWS_ACCOUNT" \
    --context region="$AWS_REGION" \
    --context environment="$ENVIRONMENT" \
    --require-approval never \
    --progress events \
    --outputs-file "outputs-$ENVIRONMENT.json"

if [[ $? -eq 0 ]]; then
    print_success "Infrastructure deployment completed successfully"
    
    # Display outputs
    if [[ -f "outputs-$ENVIRONMENT.json" ]]; then
        print_status "Deployment outputs:"
        cat "outputs-$ENVIRONMENT.json" | jq '.'
    fi
    
    print_status "Deployment Summary:"
    echo "  Environment: $ENVIRONMENT"
    echo "  Account: $AWS_ACCOUNT"
    echo "  Region: $AWS_REGION"
    echo "  Stack Name: TamIntelligenceAssistantV2-$ENVIRONMENT"
    echo ""
    print_success "TAM Intelligence Assistant v2 deployed successfully!"
    
else
    print_error "Infrastructure deployment failed"
    exit 1
fi
